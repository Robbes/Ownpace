// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT FAILED, AND IS THERE NO MORE (0058 T21, 2026-12-31).
 *
 * Of a file whose name the new account does not take, the app says: rename it in the old account.
 * Somebody does, and the file is copied under its new name. The failure under the old one stayed on
 * *Could not be copied*, and the migration went on waiting for an answer about a file that is not there:
 * no listing names it again, so no pass came back to it. The same for one that its owner threw away.
 *
 * So a failure is over when a whole listing does not name its file. At once where the same file, by the
 * source's own handle, is listed under another name. Otherwise after as many listings in a row as a deletion
 * takes to be told, since one that does not name a file is no evidence yet (`DELETION_CONFIRMATIONS`). One
 * that names it again ends such a run, as it does for a copy (`takeBackClaims`).
 *
 *  - NEVER COPIED: the row ends (`Ledger.endFailure`), and there is nothing to tell.
 *  - ITS COPY IS THERE, and a change to it could not be written: the copy is one like any other again, and
 *    is told as moved or as deleted, as any other is.
 *
 * WHAT IF IT COMES BACK. A share that was away for a day is listed again, and nothing in it changed since. So
 * its folder is read from the beginning the next time (`readInFull`): the file is handed over, and tried.
 *
 * AND OF THE OTHER DATA TYPES (0092 T28, 2026-12-31). An email that could not be copied, and that its owner
 * threw away since, stayed on the list too, and the check before the switch called it missing. No listing says
 * on every pass what is there, as one of files does. But the old account tells of a mail in its bin, and of what
 * left a folder or a calendar, and that was heard for copies alone. `endFailuresOfWhatLeft` hears it for these, and
 * then looks for the item everywhere.
 */

import { DELETION_CONFIRMATIONS, type DiscoveryDomain, type Ledger, type LedgerRecord, type MappingId, type TenantId } from '@openmig/shared';
import { hasACopy } from './further-places.ts';

/** How many rows are asked for at once. */
const AT_ONCE = 500;

export async function endFailuresOfWhatIsGone(args: {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly domain: DiscoveryDomain;
  readonly ledger: Ledger;
  /** The failures that stood when the pass began, by key. */
  readonly failed: Iterable<string>;
  /** Whether a listing of this pass names the key, or what is under it. */
  readonly isNamed: (naturalKeyHash: string) => boolean;
  /** The key that the source's own handle for a file is listed under now. */
  readonly namedAs: (sourceRef: string) => string | undefined;
  /** Whether nothing can be said of a row, since the place it was in was not looked through. */
  readonly nobodyKnows: (row: LedgerRecord) => boolean;
  /** A change could not be written to its copy, and that is no failure any more. */
  readonly noLongerFailed: (row: LedgerRecord) => Promise<void>;
  /** Has the next pass read a collection from its beginning. */
  readonly readInFull: (collection: string) => Promise<void>;
}): Promise<number> {
  const { tenantId, mappingId, domain, ledger, isNamed, namedAs, nobodyKnows, noLongerFailed, readInFull } = args;
  if (!ledger.endFailure) return 0;
  const keys = [...args.failed].filter((key) => !isNamed(key));
  const folders = new Set<string>();
  let over = 0;
  for (let from = 0; from < keys.length; from += AT_ONCE) {
    for (const row of await rowsOf(ledger, tenantId, mappingId, domain, keys.slice(from, from + AT_ONCE))) {
      // Copied since, or its owner decided about it.
      if (row.status !== 'failed') continue;
      const key = row.naturalKeyHash;
      if (nobodyKnows(row)) continue;
      const now = row.sourceRef === undefined ? undefined : namedAs(row.sourceRef);
      if (now === undefined && (await ledger.recordAbsent(tenantId, mappingId, domain, key)) < DELETION_CONFIRMATIONS) continue;
      if (hasACopy(row)) await noLongerFailed(row);
      else if (!(await ledger.endFailure(tenantId, mappingId, domain, key, now))) continue;
      over += 1;
      if (row.collection) folders.add(row.collection);
    }
  }
  for (const folder of folders) await readInFull(folder);
  return over;
}

/**
 * The same for email, events, tasks and contacts (0092 T28), ONLY AFTER A LOOK THROUGH EVERYTHING (T32, 2027-01-01).
 *
 * Nobody else says a word about an item that has no copy. Most of these sources name what changed, and no more: one
 * that waits for an answer is not in a listing, and is there all the same. Its own folder may have another name since,
 * or it lies in a second one as well. So that it is missed (`isMissed`) is a reason to look, and everything is read
 * from its beginning by the next pass. What that pass does not meet is gone, and one that it meets stays on the list.
 */
export async function endFailuresOfWhatLeft(args: {
  readonly tenantId: TenantId;
  readonly mappingId: MappingId;
  readonly domain: DiscoveryDomain;
  readonly ledger: Ledger;
  /** The failures that stood when the pass began, by key, and that it did not meet again. */
  readonly failed: ReadonlyArray<string>;
  /** Whether the pass saw the item, there or elsewhere. */
  readonly isAlive: (row: LedgerRecord) => Promise<boolean>;
  /** Whether the pass looked through everything there is, and so would have met it. */
  readonly lookedEverywhere: (row: LedgerRecord) => boolean;
  /** Whether the old account said that it is gone from where it was, or has it in its bin. */
  readonly isSaidToBeGone: (row: LedgerRecord) => boolean;
  /** Whether it was to be met where it was, and was not; or that place is gone. */
  readonly isMissed: (row: LedgerRecord) => boolean;
  /** A change could not be written to its copy, and that is no failure any more. */
  readonly noLongerFailed: (row: LedgerRecord) => Promise<void>;
  /** Has the next pass read everything from its beginning, and the place it was in once that is there again. */
  readonly lookEverywhere: (row: LedgerRecord) => Promise<void>;
}): Promise<number> {
  const { tenantId, mappingId, domain, ledger, failed, isAlive, lookedEverywhere, isSaidToBeGone, isMissed, noLongerFailed, lookEverywhere } = args;
  if (!ledger.endFailure) return 0;
  let over = 0;
  for (let from = 0; from < failed.length; from += AT_ONCE) {
    for (const row of await rowsOf(ledger, tenantId, mappingId, domain, failed.slice(from, from + AT_ONCE))) {
      const key = row.naturalKeyHash;
      // Copied since, or its owner decided about it. Or it is there, and that ends a run of absences (`takeBackClaims`).
      if (row.status !== 'failed' || (await isAlive(row))) continue;
      const saidToBeGone = isSaidToBeGone(row);
      const everywhere = lookedEverywhere(row);
      if (!everywhere && !saidToBeGone && !isMissed(row)) continue;
      // The old account says so, and it is nowhere else. Or it was not met twice in a row, the second time by a look at all there is.
      if (!(everywhere && saidToBeGone)) {
        const listings = await ledger.recordAbsent(tenantId, mappingId, domain, key);
        // Not for ever: an account that one pass cannot read through would start over each time, and never come to its
        // end (0092 T35). Then the failure stays on the list, for its owner. Or until the old account says that it is
        // gone from where it was, which it says once.
        if (listings <= DELETION_CONFIRMATIONS || saidToBeGone) await lookEverywhere(row);
        if (!everywhere || listings < DELETION_CONFIRMATIONS) continue;
      }
      if (hasACopy(row)) await noLongerFailed(row);
      else if (!(await ledger.endFailure(tenantId, mappingId, domain, key))) continue;
      over += 1;
    }
  }
  return over;
}

async function rowsOf(ledger: Ledger, tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain, keys: ReadonlyArray<string>): Promise<ReadonlyArray<LedgerRecord>> {
  if (ledger.findMany) return [...(await ledger.findMany(tenantId, mappingId, domain, keys)).values()];
  const rows = await Promise.all(keys.map((key) => ledger.find(tenantId, mappingId, domain, key)));
  return rows.filter((row) => row !== undefined);
}
