// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ANOTHER FILE HAS ITS NAME IN THE NEW ACCOUNT (workplan 0058 T23; the owner, 2027-01-01).
 *
 * Somebody has a *cv.pdf* in the old account, and another *cv.pdf* in the new one. Theirs is left alone (hard rule 2), so
 * ours is not copied. All that was said of it was *Yours already*, as of a file that is there. Whoever then emptied the old
 * account had lost it. The same of two old accounts that each have a *cv.pdf*, and of a file that was copied by hand
 * before and changed in the old account since.
 *
 * So the writer that finds a file under the name of one that it is to write says whether it is another file, and which one
 * (`UpsertResult.nameTaken`), and the row keeps that (`LedgerRecord.nameTaken`). It is no failure, for there is nothing
 * to answer: from one Nextcloud to another it is the case of some ten example files that nobody made.
 *
 * WHICH ONE, because what stands there can change. Its owner gives it another name, or copies the file over by hand, as the
 * report advises. Or a pass writes ours, and is cut off before it can put that down. So a pass asks at its beginning what
 * stands at each of those names, and where it is not the one of then, it is held against the row once more: how large
 * the file is, and what its fingerprint is. Nothing is read in the old account for that.
 */

import type { WhatStandsThere } from './ports.ts';
import { CONTAINER_FINGERPRINT_VERSION, sameFingerprintVersion, versionOf } from './fingerprint-scheme.ts';

/**
 * Up to this size a file that stands there is read, where its size and its date do not tell. An old *.doc* or *.xls* has a
 * size that comes in steps, so one that was edited can be as large as before. The file of the old account is read at
 * this moment as well, for the fingerprint on its row.
 */
export const READ_TO_COMPARE_UP_TO_BYTES = 10 * 1024 * 1024;

export interface FileToPlace {
  /** What there is to write. Not what a listing says: some providers hand over more bytes than they list. */
  readonly sizeBytes: number | undefined;
  /** The date that a copy of it gets (`dateForTheCopy`). */
  readonly date?: Date | undefined;
  /** An export that was made for us (`RawFileItem.rendering`): other bytes each time, so it is told by its parts. */
  readonly rendering?: boolean | undefined;
  /** Its fingerprint, as its row keeps it. */
  readonly hash: () => Promise<string>;
}

const inSeconds = (date: Date): number => Math.floor(date.getTime() / 1000);

/**
 * Whether what stands there is another file than this one. Yes is only said of what is known. Where nobody can tell, the
 * answer is no, and the file is taken for the same one, as it always was. A server that does not answer right now is no
 * word on it, though: that is thrown, and the question is asked again on the next pass.
 */
export async function isAnotherFile(toPlace: FileToPlace, there: Pick<WhatStandsThere, 'sizeBytes' | 'date' | 'hash'>): Promise<boolean> {
  const sizeThere = there.sizeBytes !== undefined && there.sizeBytes >= 0 ? there.sizeBytes : undefined;
  if (toPlace.rendering !== true) {
    if (toPlace.sizeBytes === undefined || sizeThere === undefined) return false;
    if (toPlace.sizeBytes !== sizeThere) return true;
  }
  // As large, and of the same second: a copy that an earlier migration made, or that its owner brought with its date.
  if (toPlace.date && there.date && inSeconds(toPlace.date) === inSeconds(there.date)) return false;
  if (sizeThere === undefined || sizeThere > READ_TO_COMPARE_UP_TO_BYTES) return false;
  const hashThere = await there.hash(toPlace.rendering === true ? 'container-parts' : 'bytes');
  if (hashThere === undefined) return false;
  const hash = await toPlace.hash();
  return sameFingerprintVersion(hash, hashThere) && hash !== hashThere;
}

/** A file as its row in the ledger has it: how large it was, and its fingerprint. Its date is not on the row. */
export const asItsRowHasIt = (row: { readonly sizeBytes?: number | undefined; readonly contentHash: string }): FileToPlace => ({
  // A row that never had the file's own bytes says nothing of them (0058 T24).
  sizeBytes: row.contentHash === '' ? undefined : row.sizeBytes,
  rendering: versionOf(row.contentHash) === CONTAINER_FINGERPRINT_VERSION,
  hash: () => Promise.resolve(row.contentHash),
});

/** What to call a file by, and the version of it, where the server has no word of its own for that (an ETag). */
export const bySizeAndDate = (there: { readonly sizeBytes?: number | undefined; readonly date?: Date | undefined }): string =>
  `${there.sizeBytes ?? '?'} bytes, ${there.date?.toISOString() ?? 'no date'}`;
