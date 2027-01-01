// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ANOTHER FILE HAS ITS NAME IN THE NEW ACCOUNT (workplan 0058 T23; the owner, 2027-01-01).
 *
 * Somebody has a *cv.pdf* in the old account, and another *cv.pdf* in the new one. Theirs is left alone (hard rule 2), so
 * ours is not copied. All that was said of it was *Yours already*, as of a file that is there. Whoever then emptied the old
 * account had lost it. The same of two old accounts that each have a *cv.pdf*, and of a file that was copied by hand
 * before and changed in the old account since.
 *
 * So the writer that finds a file under the name of one that it is to write says whether it is another file
 * (`UpsertResult.nameTaken`), and the row keeps that (`LedgerRecord.nameTaken`). It is no failure, for there is nothing
 * to answer: from one Nextcloud to another it is the case of some ten example files that nobody made.
 */

import type { TargetHashScheme } from './ports.ts';
import { sameFingerprintVersion } from './fingerprint-scheme.ts';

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

export interface FileThatIsThere {
  readonly sizeBytes?: number | undefined;
  /** When it last changed, where the new account says so. Our own copies have the date of their file (0058 T12). */
  readonly date?: Date | undefined;
  /** The same fingerprint of this one, or undefined where it cannot be read. */
  readonly hash: (scheme: TargetHashScheme) => Promise<string | undefined>;
}

const inSeconds = (date: Date): number => Math.floor(date.getTime() / 1000);

/**
 * Whether what stands there is another file than this one. Yes is only said of what is known. Where nobody can tell, the
 * answer is no, and the file is taken for the same one, as it always was.
 */
export async function isAnotherFile(toPlace: FileToPlace, there: FileThatIsThere): Promise<boolean> {
  const sizeThere = there.sizeBytes !== undefined && there.sizeBytes >= 0 ? there.sizeBytes : undefined;
  if (toPlace.rendering !== true) {
    if (toPlace.sizeBytes === undefined || sizeThere === undefined) return false;
    if (toPlace.sizeBytes !== sizeThere) return true;
  }
  // As large, and of the same second: a copy that an earlier migration made, or that its owner brought with its date.
  if (toPlace.date && there.date && inSeconds(toPlace.date) === inSeconds(there.date)) return false;
  if (sizeThere === undefined || sizeThere > READ_TO_COMPARE_UP_TO_BYTES) return false;
  const hashThere = await there.hash(toPlace.rendering === true ? 'container-parts' : 'bytes').catch(() => undefined);
  if (hashThere === undefined) return false;
  const hash = await toPlace.hash();
  return sameFingerprintVersion(hash, hashThere) && hash !== hashThere;
}
