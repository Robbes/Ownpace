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
import { containerParts } from './container-hash.ts';
import { FINGERPRINT_OF_NOTHING, sameFingerprintVersion } from './fingerprint-scheme.ts';
import { dateForTheCopy, type RawFileItem } from './file.ts';
import { fileContentHash } from './hash.ts';
import { loggableWords } from './loggable-error.ts';
import { log } from './logger.ts';
import { aboutThese } from './names-in-the-log.ts';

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
  /** What is known of an export that was made for us (`asItWasMadeForUs`). Of a file of its owner's there is no such thing. */
  readonly madeForUs?: MadeForUs | undefined;
  /** Its fingerprint, as its row keeps it. Undefined where nobody has it. */
  readonly hash: () => Promise<string | undefined>;
}

/**
 * AN EXPORT THAT WAS MADE FOR US has other bytes each time, and it is told by its parts (ADR-0046). Two kinds have some other
 * parts each time as well: a deck of Google Slides as *.pptx*, and a Doc as *.odt*. None of those is called unimportant here.
 * A part that was measured to stay the same and differs is proof. Where only the others differ, the size decides, which was
 * measured to move by four bytes at the most.
 */
export interface MadeForUs {
  /** Each of its parts by its name, or undefined where it has none, as a PDF. */
  readonly parts: () => ReadonlyMap<string, string> | undefined;
  /** Whether a part was measured to be another one on each export. */
  readonly moves: (part: string) => boolean;
}

/** As ADR-0046 has it: five parts of a deck, and one of a Doc. */
const PARTS_THAT_MOVE: Readonly<Record<string, RegExp>> = { pptx: /\.rels$|^ppt\/theme\//, odt: /^settings\.xml$/ };

export const asItWasMadeForUs = (raw: Pick<RawFileItem, 'madeForUs' | 'content' | 'item'>): MadeForUs | undefined => {
  if (!raw.madeForUs) return undefined;
  const moving = PARTS_THAT_MOVE[raw.item.path.split('.').pop()!.toLowerCase()];
  return { parts: () => containerParts(raw.content ?? new Uint8Array(0)) ?? undefined, moves: (part) => moving?.test(part) === true };
};

/** The parts that two containers do not have alike. */
const differing = (ours: ReadonlyMap<string, string>, theirs: ReadonlyMap<string, string>): string[] =>
  [...new Set([...ours.keys(), ...theirs.keys()])].filter((part) => ours.get(part) !== theirs.get(part));

/** Two exports of one document are as long as each other to within this many bytes. Four were measured. */
const AN_EXPORT_MOVES_BY = 64;

const inSeconds = (date: Date): number => Math.floor(date.getTime() / 1000);

/**
 * Whether what stands there is another file than this one. Yes is only said of what is known. Where nobody can tell, the
 * answer is no, and the file is taken for the same one, as it always was. A server that does not answer right now is no
 * word on it, though: that is thrown, and the question is asked again on the next pass.
 */
export async function isAnotherFile(toPlace: FileToPlace, there: Pick<WhatStandsThere, 'sizeBytes' | 'date' | 'read'>): Promise<boolean> {
  const sizeThere = there.sizeBytes !== undefined && there.sizeBytes >= 0 ? there.sizeBytes : undefined;
  const { madeForUs, sizeBytes } = toPlace;
  if (sizeBytes === undefined || sizeThere === undefined) return false;
  const asLong = madeForUs ? Math.abs(sizeBytes - sizeThere) <= AN_EXPORT_MOVES_BY : sizeBytes === sizeThere;
  if (!madeForUs && !asLong) return true;
  // As large, and of the same second: a copy that an earlier migration made, or that its owner brought with its date.
  if (toPlace.date && there.date && inSeconds(toPlace.date) === inSeconds(there.date)) return false;
  if (sizeThere > READ_TO_COMPARE_UP_TO_BYTES) return !asLong;
  const theirs = await there.read();
  if (theirs === undefined) return false;
  const [parts, partsThere] = madeForUs ? [madeForUs.parts(), containerParts(theirs)] : [];
  if (madeForUs && parts && partsThere) {
    const others = differing(parts, partsThere);
    return others.length > 0 && (!asLong || others.some((part) => !madeForUs.moves(part)));
  }
  // By the bytes, then. So is an export that has no parts, or that is held against something that has none: what somebody
  // made there, or an empty file.
  const [hash, hashThere] = [await toPlace.hash(), fileContentHash(theirs)];
  return hash !== undefined && sameFingerprintVersion(hash, hashThere) && hash !== hashThere;
}

/**
 * The same for a writer that found a file under the name of one that it is to write: which one that is, or false for the same
 * one. Nothing where that is gone again by now, or where the new account does not say. The file is adopted then as it always
 * was, nothing fails for it, and the next pass asks what stands there (`Ledger.namesToAskAbout`).
 */
export async function whoHasTheName(
  raw: RawFileItem,
  path: string,
  hash: () => Promise<string>,
  whatStandsThere: () => Promise<WhatStandsThere | undefined>,
): Promise<{ readonly nameTaken?: string | false }> {
  try {
    const there = await whatStandsThere();
    if (!there) return {};
    const toPlace = { sizeBytes: raw.content?.byteLength ?? raw.body?.sizeBytes, date: dateForTheCopy(raw.item), madeForUs: asItWasMadeForUs(raw), hash };
    return { nameTaken: (await isAnotherFile(toPlace, there)) && there.is };
  } catch (err) {
    log.warn(`[files] could not ask which file has a name in the new account, so the next pass does: ${loggableWords(aboutThese(err, [path, raw.item.path]))}`);
    return {};
  }
}

/** A file as its row in the ledger has it: how large it was, and its fingerprint. Its date is not on the row. */
export function asItsRowHasIt(row: { readonly sizeBytes?: number | undefined; readonly contentHash: string }): FileToPlace {
  // A large file that went by as a stream has the fingerprint of nothing on its row, and its own size (0058 T24). A row without
  // any fingerprint never had the file's bytes, and then its size is not theirs either.
  const unknown = row.contentHash === '' || (row.contentHash === FINGERPRINT_OF_NOTHING && (row.sizeBytes ?? 0) > 0);
  return { sizeBytes: row.contentHash === '' ? undefined : row.sizeBytes, hash: () => Promise.resolve(unknown ? undefined : row.contentHash) };
}

/** What to call a file by, and the version of it, where the server has no word of its own for that (an ETag). */
export const bySizeAndDate = (there: { readonly sizeBytes?: number | undefined; readonly date?: Date | undefined }): string =>
  `${there.sizeBytes ?? '?'} bytes, ${there.date?.toISOString() ?? 'no date'}`;
