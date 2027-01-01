// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHETHER A FAILED FIRST COPY MAY STAND THERE AFTER ALL (workplan 0149 T8, 2026-12-31).
 *
 * A proxy in front of a server waits a minute and answers 504, and the server goes on and stores the file. A
 * connection breaks right before the answer. Then nobody heard that the write was done, and the next pass finds
 * something in its place. A row that failed on a clear refusal is no such row: that says that nothing was written, and
 * what stands there since is somebody else's, like a file its owner uploaded by hand after we could not.
 *
 * NOR IS ONE THAT FAILED BEFORE ANYTHING WAS SENT (2027-01-01). A connection to the old account breaks with the same words.
 * Somebody then copied that file over by hand, with its own date, and it was taken for ours: a later change in the old
 * account was written over it. What was never read from there has no fingerprint of its content on the row, and the row
 * of something without a copy is of the last try.
 *
 * A LARGE FILE GOES THROUGH WHILE IT IS READ, and that it was cut off can be said of either side: its row has the
 * fingerprint of no bytes at all. So of such a one only the new account's own answer counts.
 *
 * It says no more than that it MAY. Whose the thing is, the writer finds out from the thing itself.
 */

import type { LedgerRecord } from './ports.ts';
import { serverWasAway } from './a-server-that-was-away.ts';

/** An answer with one of these says nothing of what became of the request; a 501 and a 507 do (`dav-retry.ts`). */
const UNCLEAR = /\bstatus:? (?:500|502|503|504|52[0-4])\b/i;

/** A connection's own words, where the code that says it better was left behind with the error. */
const CUT_OFF = /\b(?:fetch failed|econnreset|etimedout|epipe|socket hang up|other side closed|timed out|timeout|und_err_\w+|connection (?:closed|lost|reset))\b/i;

/** The fingerprint of no bytes (`fileContentHash`), which is on the row of a file that goes through while it is read. */
const OF_NO_BYTES = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
/** The words of a write that the new account answered (`webdav-target-writer.ts`). */
const ITS_ANSWER = /^(?:PUT|MOVE) failed\b/;

export function mayHaveLanded(row: Pick<LedgerRecord, 'status' | 'lastError' | 'contentHash'> | undefined): boolean {
  if (row?.status !== 'failed' || row.lastError === undefined || row.contentHash === '') return false;
  if (row.contentHash === OF_NO_BYTES) return ITS_ANSWER.test(row.lastError) && UNCLEAR.test(row.lastError);
  return UNCLEAR.test(row.lastError) || CUT_OFF.test(row.lastError) || serverWasAway(new Error(row.lastError));
}
