// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * SEVERAL LETTERS UNDER ONE MESSAGE-ID (0092 T17, 2026-12-31; built anew 2027-01-01).
 *
 * A Message-ID is meant to be one letter's own, and mostly it is. But a scanner can give every scan the same one, and a
 * letter that came directly and through a list is there twice. The ledger had one row per Message-ID. So of three scans in
 * *Inbox* the first arrived, the others were counted as something the new account had already, and nobody was told.
 *
 * So each of several has a copy and a row of its own (`letterKeyHash`). TWO RULES HOLD WHATEVER ELSE HAPPENS. The first build
 * broke both, and a second reading found it:
 *
 *  1. ORDINARY MAIL GOES THE WAY IT WENT. Nothing below is asked of a letter until there is proof that others have its id: two
 *     of them lie in one folder, a row was made for one of several, or something says that it is not the letter of any copy, as
 *     the moment at which it came in does, and it has other bytes. That last is asked of a few in one pass, and no more
 *     (`ASKED_IN_A_PASS`).
 *  2. NOBODY IS ASKED ABOUT A REMOVAL while any folder has a letter under that id (`isOneOfSeveral`). A bin says an id, and not
 *     which letter of it. What somebody was asked to delete could be the only copy of one that is still there.
 *
 * WHICH LETTER A ROW IS OF is told by the number that the source gave it in its folder and the moment it came in, and never by the id. A row whose
 * letter is where the row has it is no other letter's. One whose letter is not there any more can be that of a letter with
 * another number, which moved, or came back. Then the bytes say so, and each letter is read once for that in a pass.
 */
import { createHash } from 'node:crypto';
import { placeKeyHash, type LedgerRecord } from '@openmig/shared';
import { hasACopy } from './further-places.ts';
import { KeysSeenAlive } from './keys-seen-alive.ts';

/** The handle a row's letter has in this folder, by the ledger: undefined for one that is not here, or never said. */
export function handleIn(row: LedgerRecord, collection: string): string | undefined {
  if (row.movedToCollection === collection && row.collection !== collection) return row.movedRef;
  return row.collection === collection ? row.sourceRef : undefined;
}

/** Whether a row was made for one of several letters. A further folder of one letter has a row too (0092 T13), with a key that says so. */
export function isOneOfSeveral(row: LedgerRecord): boolean {
  return row.placeOf !== undefined && row.naturalKeyHash !== placeKeyHash(row.placeOf, row.collection ?? '');
}

/**
 * Whether the copies under one key say different things. They are of different letters then, one in each folder. Or they
 * are of one letter that was written down twice, as one that somebody sent to their own address is.
 */
export function sayDifferentThings(rows: ReadonlyArray<LedgerRecord>): boolean {
  return new Set(rows.map(({ contentHash }) => contentHash).filter((says) => says !== '')).size > 1;
}

/**
 * A folder that holds what is being written, where its server gives it no role. Each save there is another message under the
 * one id, and it is one letter. Left out of all of this by its name too, which is the safe side: then it is as it always was.
 */
export function isCalledDrafts(path: string): boolean {
  const name = path.split(/[/.\\]/).pop()!.toLowerCase();
  return ['drafts', 'draft', 'concepten', 'entwürfe', 'brouillons', 'borradores', 'bozze', 'rascunhos', 'utkast', 'kladder', 'luonnokset'].includes(name);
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
 * OF HOW MANY MESSAGE-IDS IT IS ASKED IN ONE PASS WHETHER A LETTER IS ANOTHER ONE than its row's, where nothing says it but the
 * moment, the length or the number, and of how many more where a row of an earlier release is in doubt. A scanner has one Message-ID, and nobody has many scanners. Where more letters look so, it is
 * their server: it was moved to another one and gave all of them a new date, or it guesses how long a letter is. Then that
 * says nothing, and they go the way of ordinary mail. Without this a whole mailbox would be read for it, or copied once more.
 */
export const ASKED_IN_A_PASS = 20;

/** Two moments that a server says of one letter, in its own words each time: it says them in whole seconds. */
export const atAnotherMoment = (one: string, other: string): boolean => Math.abs(Date.parse(one) - Date.parse(other)) >= 1000;

/**
 * Which letters the listing of a whole folder saw, by id and number together, in 8 bytes each. The id alone says that a letter
 * under it is there, and not which one. The number alone can have been given out again since. So of several under one id the
 * moment is kept as well at which each came in.
 */
export class LettersSeen {
  readonly #seen: KeysSeenAlive;
  readonly #arrived: ReadonlyMap<string, string>;

  constructor(
    letters: ReadonlyArray<readonly [key: string, handle: string]>,
    several: ReadonlyArray<readonly [key: string, handle: string, arrivedAt: string | undefined]> = [],
  ) {
    this.#seen = new KeysSeenAlive(letters.map(([key, handle]) => together(key, handle)));
    this.#arrived = new Map(several.flatMap(([key, handle, at]) => (at === undefined ? [] : [[together(key, handle), at]])));
  }

  has(key: string, handle: string, arrivedAt?: string): boolean {
    const letter = together(key, handle);
    const at = arrivedAt === undefined ? undefined : this.#arrived.get(letter);
    return this.#seen.has(letter) && (at === undefined || !atAnotherMoment(at, arrivedAt!));
  }
}

const together = (key: string, handle: string): string => createHash('sha256').update(`${key} ${handle}`).digest('hex');

/** Where a row's own letter is, by its number: where the row has it, or not. */
export type WhereItIs =
  | 'in its place'
  | 'not there'
  /** Its folder comes later in this pass. */
  | 'not read yet'
  /** Its folder was read, and its source named only what is new. */
  | 'nobody says';

/** Whose row a letter is, or that it has none yet. */
export type WhoseRow =
  /** Nothing says that others have its id. It goes the way of every letter: the id says which row it is. */
  | { readonly is: 'ordinary'; /** It was read, and it is the letter of this row, with a new date. */ readonly with?: LedgerRecord }
  /** A folder that can tell is still to be read. */
  | { readonly is: 'not known yet' }
  | { readonly is: 'the letter of'; readonly row: LedgerRecord }
  /** In one more folder, and none of those that left theirs: so it did not move here, and has a copy of its own (0092 T13). */
  | { readonly is: 'one more place' }
  /** Another letter than all of these rows'. `unread`: it could not be read to see whether it is one of them. */
  | { readonly is: 'another letter'; readonly unread: boolean };

export interface AskAboutALetter {
  readonly collection: string;
  readonly handle: string;
  /** Others with its id lie in this folder now. */
  readonly amongOthers: boolean;
  /** Whether the number on this row is its own letter's. Not where the server numbered the folder again, for one. */
  readonly numberHolds: (row: LedgerRecord) => boolean;
  /**
   * Whether something says that it is another letter than the one that this row's copy was made of: it came in at another
   * moment, mostly. That raises the question, and the bytes answer it. Some programs give a letter a new date where they file it.
   */
  readonly looksLikeAnother: (row: LedgerRecord) => boolean;
  /** Whether the number that this row has can be that of another letter: a release before this one wrote it, and nothing else says whose it is. */
  readonly isInDoubt: (row: LedgerRecord) => boolean;
  readonly whereIsItsLetter: (row: LedgerRecord) => WhereItIs;
  /** Whether that one is in this very folder, by its number. */
  readonly isHere: (row: LedgerRecord) => boolean;
  /** Whether this row's copy was made of this very letter, by the bytes. Undefined where the letter cannot be read. */
  readonly saysTheSame: (row: LedgerRecord) => Promise<boolean | undefined>;
}

/** Whose row this letter is, of all the rows under its id. */
export async function whoseRowItIs(rows: ReadonlyArray<LedgerRecord>, ask: AskAboutALetter): Promise<WhoseRow> {
  // A number can be on more rows than one: a server gave it out again, or a release before this one wrote it on its one row.
  const numbered = new Set(rows.filter((row) => handleIn(row, ask.collection) === ask.handle));
  const where = new Map(rows.map((row) => [row, numbered.has(row) ? ('nobody says' as const) : ask.whereIsItsLetter(row)]));
  // A listing can name what is new alone. Then it is a row that says that another one lies in this very folder.
  const anotherIsHere = rows.some((row) => !numbered.has(row) && ask.isHere(row));
  const ofSeveral = ask.amongOthers || anotherIsHere || rows.some(isOneOfSeveral);
  const itsOwn = [...numbered].filter((row) => ask.numberHolds(row) && !ask.looksLikeAnother(row));
  // One that could not be read until now has a row too. It may yet turn out to be a letter that was copied before.
  const wasRead = itsOwn.find((row) => row.contentHash !== '');
  if (wasRead) return ofSeveral || sayDifferentThings(rows) ? { is: 'the letter of', row: wasRead } : { is: 'ordinary' };

  // A row whose letter is where the row has it is that one's. This can be the letter of any other row. And it would be
  // taken for the one whose copy this folder has, also where that one went elsewhere since, and for one whose copy was
  // removed on its owner's word: then it would stay away with that one, and nobody would know.
  const left = rows.filter((row) => where.get(row) !== 'in its place' || row.status === 'tombstoned' || (!ofSeveral && row.collection === ask.collection));
  // One that came in at the same moment is the letter that the copy was made of, in another place or back in the first. So it
  // is as it always was, and nothing is read. A row of an earlier release does not say when. There it is the one with that number,
  // where nothing speaks against it. Of a row that never had any bytes nobody can tell.
  const looksTheSame = (row: LedgerRecord): boolean => (row.arrivedAt !== undefined || numbered.has(row)) && !ask.looksLikeAnother(row);
  const noneOfThese = left.some(ask.looksLikeAnother) && !left.some((row) => looksTheSame(row) || row.contentHash === '');
  // And where the copies say different things, it is asked of which of them this one is. Not where its number says it.
  const theyDiffer = sayDifferentThings(rows);
  const isOneOfThem = left.length > 0 && theyDiffer && [...numbered].every((row) => ask.looksLikeAnother(row) || ask.isInDoubt(row));
  if (!ofSeveral && !noneOfThese && !isOneOfThem) return { is: 'ordinary' };
  // One that is in its folder still, which is read later in this pass, is another place of this letter, or says nothing of it.
  if (!ofSeveral && noneOfThese && left.some((row) => hasACopy(row) && where.get(row) === 'not read yet')) return { is: 'not known yet' };

  // First the one with its number, which mostly is its own, then those whose letter left, and those whose copy is there.
  const inOrder = [...left].sort((a, b) => rank(a) - rank(b));
  function rank(row: LedgerRecord): number {
    return numbered.has(row) ? 0 : (where.get(row) === 'not read yet' ? 2 : 0) + (hasACopy(row) ? 1 : 2);
  }
  let unread = false;
  for (const row of inOrder) {
    const same = await ask.saysTheSame(row);
    if (same === undefined) unread = true;
    if (!same) continue;
    // The very same letter, in one more place or with a new date, which some mail programs give one that they file. Where the
    // copies say one thing, the id alone says which row it is.
    if (!ofSeveral && (!theyDiffer || where.get(row) === 'in its place')) return { is: 'ordinary', with: row };
    // It can be in that folder as well, and then this is the very same one a second time.
    return where.get(row) === 'not read yet' ? { is: 'not known yet' } : { is: 'the letter of', row };
  }
  if (!ofSeveral && !noneOfThese) return { is: unread ? 'ordinary' : 'one more place' };
  return itsOwn[0] ? { is: 'the letter of', row: itsOwn[0] } : { is: 'another letter', unread };
}
