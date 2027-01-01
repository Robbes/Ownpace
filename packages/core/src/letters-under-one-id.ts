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
 *     of them lie in one folder, a row was made for one of several, or it came in after the copies were made and has
 *     other bytes than each.
 *  2. NOBODY IS ASKED ABOUT A REMOVAL while any folder has a letter under that id (`isOneOfSeveral`). A bin says an id, and not
 *     which letter of it. What somebody was asked to delete could be the only copy of one that is still there.
 *
 * WHICH LETTER A ROW IS OF is told by the number that the source gave it in its folder, and never by the id. A row whose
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
 * Which letters the listing of a whole folder saw, by id and number together, in 8 bytes each. The id alone says that a letter
 * under it is there, and not which one. The number alone can have been given out again since.
 */
export class LettersSeen {
  readonly #seen: KeysSeenAlive;

  constructor(letters: ReadonlyArray<readonly [key: string, handle: string]>) {
    this.#seen = new KeysSeenAlive(letters.map(([key, handle]) => together(key, handle)));
  }

  has(key: string, handle: string): boolean {
    return this.#seen.has(together(key, handle));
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
  | { readonly is: 'ordinary' }
  /** A folder that can tell is still to be read. */
  | { readonly is: 'not known yet' }
  | { readonly is: 'the letter of'; readonly row: LedgerRecord }
  /** Another letter than all of these rows'. `unread`: it could not be read to see whether it is one of them. */
  | { readonly is: 'another letter'; readonly unread: boolean };

export interface AskAboutALetter {
  readonly collection: string;
  readonly handle: string;
  /** Others with its id lie in this folder now. */
  readonly amongOthers: boolean;
  /** Whether the number on this row is its own letter's. Not where the server numbered the folder again, for one. */
  readonly numberHolds: (row: LedgerRecord) => boolean;
  /** Whether it came in after the copy of this row was made, so that it cannot be the letter that the copy was made of. */
  readonly cameAfter: (row: LedgerRecord) => boolean;
  readonly whereIsItsLetter: (row: LedgerRecord) => WhereItIs;
  /** Whether this row's copy was made of this very letter, by the bytes. Undefined where the letter cannot be read. */
  readonly saysTheSame: (row: LedgerRecord) => Promise<boolean | undefined>;
}

/** Whose row this letter is, of all the rows under its id. */
export async function whoseRowItIs(rows: ReadonlyArray<LedgerRecord>, ask: AskAboutALetter): Promise<WhoseRow> {
  const numbered = rows.filter((row) => handleIn(row, ask.collection) === ask.handle);
  const withItsNumber = numbered.find((row) => ask.numberHolds(row)) ?? numbered[0];
  const where = new Map(rows.map((row) => [row, row === withItsNumber ? ('nobody says' as const) : ask.whereIsItsLetter(row)]));
  // A listing can name what is new alone. Then it is a row that says that another one lies in this very folder.
  const anotherIsHere = rows.some((row) => where.get(row) === 'in its place' && handleIn(row, ask.collection) !== undefined);
  const ofSeveral = ask.amongOthers || anotherIsHere || rows.some(isOneOfSeveral);
  const isItsOwn = withItsNumber !== undefined && ask.numberHolds(withItsNumber) && !ask.cameAfter(withItsNumber);
  if (isItsOwn) return ofSeveral ? { is: 'the letter of', row: withItsNumber } : { is: 'ordinary' };

  // A row whose letter is where the row has it is that one's. This can be the letter of any other row.
  const left = rows.filter((row) => where.get(row) !== 'in its place');
  if (!ofSeveral) {
    // One that is older than a copy is most likely the letter that the copy was made of, in another place or back in
    // the first. So it is as it always was, and nothing is read. Of a row that never had any bytes nobody can tell.
    if (left.length === 0 || !left.every((row) => ask.cameAfter(row) && row.contentHash !== '')) return { is: 'ordinary' };
  } else if (left.some((row) => where.get(row) === 'not read yet')) return { is: 'not known yet' };

  // First the one with its number, which mostly is its own, and then those whose copy is there.
  const inOrder = [...left].sort((a, b) => rank(a) - rank(b));
  function rank(row: LedgerRecord): number {
    return row === withItsNumber ? 0 : hasACopy(row) ? 1 : 2;
  }
  let unread = false;
  for (const row of inOrder) {
    const same = await ask.saysTheSame(row);
    if (same === undefined) unread = true;
    // The very same letter with a new date, which some mail programs give one that they file.
    if (same) return ofSeveral ? { is: 'the letter of', row } : { is: 'ordinary' };
  }
  return { is: 'another letter', unread };
}
