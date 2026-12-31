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

async function rowsOf(ledger: Ledger, tenantId: TenantId, mappingId: MappingId, domain: DiscoveryDomain, keys: ReadonlyArray<string>): Promise<ReadonlyArray<LedgerRecord>> {
  if (ledger.findMany) return [...(await ledger.findMany(tenantId, mappingId, domain, keys)).values()];
  const rows = await Promise.all(keys.map((key) => ledger.find(tenantId, mappingId, domain, key)));
  return rows.filter((row) => row !== undefined);
}
