// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHOSE ROW A LETTER IS (0092 T17, 2026-12-31), where several share one Message-ID: by the number the source gives it, and
 * where that says nothing, by what the letter says. The passes are held to it in `two-letters-under-one-id.unit.test.ts` and
 * `several-letters-under-one-id.unit.test.ts`; this holds the choice alone, and what is read for it.
 */
import { describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, letterKeyHash, naturalKeyHash, placeKeyHash, type LedgerRecord } from '@openmig/shared';
import { atAnotherMoment, handleIn, isCalledDrafts, isOneOfSeveral, LettersSeen, severalUnderOneKey, whoseRowItIs, type AskAboutALetter, type WhereItIs } from './letters-under-one-id.ts';

const KEY = naturalKeyHash('<scan@printer.example>');
const row = (says: string, more: Partial<LedgerRecord> = {}): LedgerRecord => ({
  tenantId: asTenantId('00920017-e29b-41d4-a716-446655440001'),
  mappingId: asMappingId('00920017-e29b-41d4-a716-446655440002'),
  itemType: 'email',
  naturalKeyHash: KEY,
  contentHash: says,
  targetId: `copy of ${says}`,
  createdAt: '2026-12-31T09:00:00.000Z',
  status: 'copied',
  collection: 'INBOX',
  ...more,
});
/** The row of the nth letter in a folder, and that of a further folder of one letter (0092 T13). */
const nth = (n: number, says: string, more: Partial<LedgerRecord> = {}): LedgerRecord =>
  row(says, { naturalKeyHash: letterKeyHash(KEY, more.collection ?? 'INBOX', n), placeOf: KEY, ...more });
const place = (collection: string, says: string, more: Partial<LedgerRecord> = {}): LedgerRecord =>
  row(says, { collection, naturalKeyHash: placeKeyHash(KEY, collection), placeOf: KEY, ...more });

/** Whose row a letter is that has this number and says this: the copy of that row, or what else is known of it. */
async function whose(
  rows: LedgerRecord[],
  letter: { readonly at: string; readonly says?: string | undefined },
  how: Partial<Pick<AskAboutALetter, 'amongOthers'>> & {
    /** Where the letters of these rows are, by what they say. All the others are not there. */
    readonly where?: Readonly<Record<string, WhereItIs>>;
    /** And that is another folder than the one this letter is in. */
    readonly elsewhere?: boolean;
    /** Than the letters of all these rows, or of those whose copies say this. */
    readonly atAnotherTime?: boolean | string[];
    readonly numbersHold?: (row: LedgerRecord) => boolean;
    /** The numbers are of an earlier release. */
    readonly inDoubt?: boolean;
  } = {},
) {
  const held: string[] = [];
  const answer = await whoseRowItIs(rows, {
    collection: 'INBOX',
    handle: letter.at,
    amongOthers: how.amongOthers === true,
    numberHolds: how.numbersHold ?? (() => true),
    looksLikeAnother: (one) => how.atAnotherTime === true || (Array.isArray(how.atAnotherTime) && how.atAnotherTime.includes(one.contentHash)),
    isInDoubt: () => how.inDoubt === true,
    whereIsItsLetter: (one) => how.where?.[one.contentHash] ?? 'not there',
    isHere: (one) => how.where?.[one.contentHash] === 'in its place' && !how.elsewhere && handleIn(one, 'INBOX') !== undefined,
    saysTheSame: (one) => {
      held.push(one.contentHash);
      return Promise.resolve(letter.says === undefined ? undefined : letter.says === one.contentHash);
    },
  });
  return { is: answer.is === 'the letter of' ? answer.row.targetId : answer.is === 'another letter' && answer.unread ? 'another letter, unread' : answer.is, held };
}

describe('ordinary mail', () => {
  it('goes the way it always went, and nothing of it is read', async () => {
    const one = row('hello', { sourceRef: 'INBOX:1' });
    const asEver = { is: 'ordinary', held: [] };
    expect(await whose([one], { at: 'INBOX:1', says: 'hello' })).toEqual(asEver);
    // It came back, or its server numbered the folder again. It is older than its copy.
    expect(await whose([one], { at: 'INBOX:7', says: 'hello' })).toEqual(asEver);
    expect(await whose([one], { at: 'INBOX:1', says: 'hello' }, { numbersHold: () => false })).toEqual(asEver);
    // It lies in another folder too, each with a copy (0092 T13).
    const inTwo = [row('hello', { collection: 'Sent', sourceRef: 'Sent:4' }), place('INBOX', 'hello', { sourceRef: 'INBOX:1' })];
    expect(await whose(inTwo, { at: 'INBOX:1', says: 'hello' }, { where: { hello: 'in its place' } })).toEqual(asEver);
    expect(await whose(inTwo, { at: 'INBOX:9', says: 'hello' })).toEqual(asEver);
    // It went to another folder, and was copied back into the first one from there.
    const wentAway = row('hello', { sourceRef: 'INBOX:1', movedToCollection: 'Sent', movedRef: 'Sent:4' });
    expect(await whose([wentAway], { at: 'INBOX:2', says: 'hello' }, { where: { hello: 'in its place' }, elsewhere: true })).toEqual(asEver);
  });

  it('is read once where it came in after its copy was made, and is the same one: a program that files mail gave it a new date', async () => {
    expect(await whose([row('hello', { sourceRef: 'Sent:4', collection: 'Sent' })], { at: 'INBOX:1', says: 'hello' }, { atAnotherTime: true })).toEqual({
      is: 'ordinary',
      held: ['hello'],
    });
  });

  it('is asked nothing of a row that never had any bytes', async () => {
    expect(await whose([row('', { status: 'failed' })], { at: 'INBOX:1', says: 'hello' }, { atAnotherTime: true })).toEqual({ is: 'ordinary', held: [] });
  });
});

describe('that there are several', () => {
  it('is said by the folder, by a row, or by a letter that came in later and says something else', async () => {
    const one = row('one', { sourceRef: 'INBOX:1' });
    const two = { at: 'INBOX:2', says: 'two' };
    expect((await whose([one], two)).is).toBe('ordinary');
    expect((await whose([one], two, { amongOthers: true })).is).toBe('another letter');
    expect((await whose([one], two, { where: { one: 'in its place' } })).is).toBe('another letter');
    expect((await whose([one], two, { atAnotherTime: true })).is).toBe('another letter');
    expect((await whose([one, nth(2, 'three', { sourceRef: 'INBOX:3' })], two)).is).toBe('another letter');
  });

  it('is not said by a letter in another folder, nor by the row of a further folder', () => {
    expect([row('one'), place('Sent', 'one'), nth(2, 'two'), nth(2, 'two', { collection: 'Sent' })].map(isOneOfSeveral)).toEqual([false, false, true, true]);
  });
});

describe('whose row one of several is', () => {
  const rows = [row('one', { sourceRef: 'INBOX:1' }), nth(2, 'two', { sourceRef: 'INBOX:2' }), nth(3, 'three', { sourceRef: 'INBOX:3' })];

  it('is told by its number, and nothing is read', async () => {
    expect(await whose(rows, { at: 'INBOX:2', says: 'two' }, { amongOthers: true })).toEqual({ is: 'copy of two', held: [] });
  });

  it('is told by what it says where its number is on no row: it left, and came back', async () => {
    expect(await whose(rows, { at: 'INBOX:8', says: 'two' })).toEqual({ is: 'copy of two', held: ['one', 'two'] });
    expect(await whose(rows, { at: 'INBOX:8', says: 'four' })).toEqual({ is: 'another letter', held: ['one', 'two', 'three'] });
  });

  it('is never the row of a letter that is in its place: this is the very same one a second time', async () => {
    expect(await whose(rows, { at: 'INBOX:8', says: 'two' }, { where: { one: 'in its place', two: 'in its place' } })).toEqual({ is: 'another letter', held: ['three'] });
  });

  it('is not that of the letter whose copy this folder has, where that one went elsewhere', async () => {
    // Nothing else says that there are two: the first one is in another folder by now, and this one came in later.
    const went = row('one', { sourceRef: 'INBOX:1', movedToCollection: 'Scans', movedRef: 'Scans:1' });
    const how = { where: { one: 'in its place' as const }, elsewhere: true, atAnotherTime: true };
    expect((await whose([went], { at: 'INBOX:2', says: 'two' }, how)).is).toBe('another letter');
    expect((await whose([went], { at: 'INBOX:2', says: 'one' }, how)).is, 'copied back from there').toBe('ordinary');
  });

  it('waits while a folder that can tell is still to be read', async () => {
    expect((await whose(rows, { at: 'INBOX:8', says: 'two' }, { where: { two: 'not read yet' } })).is).toBe('not known yet');
    // And not for a folder whose letter says something else.
    expect((await whose(rows, { at: 'INBOX:8', says: 'two' }, { where: { one: 'not read yet' } })).is).toBe('copy of two');
    expect((await whose(rows, { at: 'INBOX:8', says: 'four' }, { where: { one: 'not read yet' } })).is).toBe('another letter');
    expect((await whose(rows, { at: 'INBOX:8', says: 'two' }, { where: { two: 'nobody says' } })).is).toBe('copy of two');
  });

  it('goes by what it says where the numbers do not hold, and asks the row with its number first', async () => {
    const numbersHold = () => false;
    expect(await whose(rows, { at: 'INBOX:3', says: 'three' }, { numbersHold })).toEqual({ is: 'copy of three', held: ['three'] });
    // Each has the number now that another one had.
    expect(await whose(rows, { at: 'INBOX:3', says: 'one' }, { numbersHold })).toEqual({ is: 'copy of one', held: ['three', 'one'] });
  });

  it('goes by the number that holds, of two rows with that number', async () => {
    // A release before this one gave its one row the number of the last letter, which has a row of its own by now.
    const two = [row('one', { sourceRef: 'INBOX:3' }), nth(2, 'three', { sourceRef: 'INBOX:3' })];
    expect(await whose(two, { at: 'INBOX:3', says: 'three' }, { numbersHold: (one) => one !== two[0] })).toEqual({ is: 'copy of three', held: [] });
  });

  it('is no row whose copy was made before the letter came in, unless it says the same', async () => {
    expect(await whose(rows, { at: 'INBOX:3', says: 'four' }, { atAnotherTime: true })).toEqual({ is: 'another letter', held: ['three', 'one', 'two'] });
    expect((await whose(rows, { at: 'INBOX:3', says: 'three' }, { atAnotherTime: true })).is).toBe('copy of three');
  });

  it('is asked of the copies that are there before those that were removed', async () => {
    const removed = row('same', { status: 'tombstoned', targetId: 'the removed copy' });
    expect((await whose([removed, nth(2, 'same', { targetId: 'the other copy' })], { at: 'INBOX:8', says: 'same' })).is).toBe('the other copy');
  });

  it('says so where the letter could not be read, for then nobody knows', async () => {
    expect((await whose(rows, { at: 'INBOX:8' })).is).toBe('another letter, unread');
  });

  it('is its own failure as long as it cannot be read, and may then turn out to have a copy already', async () => {
    const failed = nth(4, '', { sourceRef: 'INBOX:8', status: 'failed', targetId: 'no copy yet' });
    expect((await whose([...rows, failed], { at: 'INBOX:8' })).is).toBe('no copy yet');
    expect((await whose([...rows, failed], { at: 'INBOX:8', says: 'four' })).is).toBe('no copy yet');
    expect((await whose([...rows, failed], { at: 'INBOX:8', says: 'two' })).is).toBe('copy of two');
  });
});

describe('copies that say different things, one in each folder', () => {
  const inThree = [row('one', { collection: 'Sent', sourceRef: 'Sent:1' }), place('INBOX', 'two', { sourceRef: 'INBOX:1' }), place('Scans', 'three', { sourceRef: 'Scans:1' })];

  it('have a letter that goes into the folder where another one was told by what it says', async () => {
    // The one that was in the inbox is gone, and the third one was put there.
    expect((await whose(inThree, { at: 'INBOX:2', says: 'three' }, { where: { one: 'in its place' }, elsewhere: true })).is).toBe('copy of three');
    expect((await whose(inThree, { at: 'INBOX:2', says: 'three' }, { where: { three: 'not read yet' } })).is).toBe('not known yet');
  });

  it('and where it is none of those that left, it did not move here: it is one more place of another, and has a copy there', async () => {
    const [inSent, , inScans] = inThree;
    expect((await whose([inSent!, inScans!], { at: 'INBOX:2', says: 'one' }, { where: { one: 'in its place' } })).is).toBe('one more place');
    expect((await whose(inThree, { at: 'INBOX:2', says: 'four' })).is).toBe('one more place');
    expect((await whose(inThree, { at: 'INBOX:2' })).is, 'and it goes the way it went where it cannot be read').toBe('ordinary');
  });

  it('and it goes the way it always went where each is in its place, or by its number', async () => {
    const [inSent, , inScans] = inThree;
    expect(await whose([inSent!, inScans!], { at: 'INBOX:2', says: 'one' }, { where: { one: 'in its place', three: 'in its place' } })).toEqual({ is: 'ordinary', held: [] });
    expect(await whose(inThree, { at: 'INBOX:1', says: 'two' }, { numbersHold: () => false })).toEqual({ is: 'ordinary', held: [] });
    expect(await whose(inThree, { at: 'INBOX:1', says: 'two' })).toEqual({ is: 'copy of two', held: [] });
  });

  it('have a letter told by its number and its moment, and nothing is read: the id alone would take it for the one of this folder', async () => {
    const went = place('Scans', 'three', { sourceRef: 'Scans:1', movedToCollection: 'INBOX', movedRef: 'INBOX:2' });
    expect(await whose([inThree[0]!, inThree[1]!, went], { at: 'INBOX:2', says: 'three' })).toEqual({ is: 'copy of three', held: [] });
  });

  it('is not the one whose number it has, where that one came in at another moment: the server gave the number out again', async () => {
    expect((await whose(inThree, { at: 'INBOX:1', says: 'three' }, { where: { one: 'in its place' }, elsewhere: true, atAnotherTime: ['one', 'two'] })).is).toBe('copy of three');
  });

  it('but the same words in two folders are one letter, and nothing is read for it', async () => {
    const same = [row('hello', { collection: 'Sent', sourceRef: 'Sent:1' }), place('INBOX', 'hello', { sourceRef: 'INBOX:1' }), place('Scans', '', { status: 'failed' })];
    expect(await whose(same, { at: 'INBOX:2', says: 'hello' })).toEqual({ is: 'ordinary', held: [] });
  });
});

describe('the number of a letter in a folder', () => {
  it('is that of its first folder there, and of the one it went to in that one', () => {
    const moved = row('one', { collection: 'Archive', sourceRef: 'Archive:4', movedToCollection: 'INBOX', movedRef: 'INBOX:3' });
    expect([handleIn(moved, 'INBOX'), handleIn(moved, 'Archive'), handleIn(moved, 'Sent')]).toEqual(['INBOX:3', 'Archive:4', undefined]);
    expect(handleIn(row('one', { collection: 'Archive', movedToCollection: 'INBOX' }), 'INBOX'), 'a move nobody is sure of').toBeUndefined();
  });

  it('is kept together with its id, for a server can give a number out again', () => {
    const seen = new LettersSeen([['a', 'INBOX:1'], ['b', 'INBOX:2']]);
    expect([seen.has('a', 'INBOX:1'), seen.has('b', 'INBOX:2'), seen.has('a', 'INBOX:2'), seen.has('c', 'INBOX:1')]).toEqual([true, true, false, false]);
    expect(new LettersSeen([]).has('a', 'INBOX:1')).toBe(false);
    // Of several under one id it is known when each came in, and a row can say it of its letter.
    const [nine, ten] = ['2027-01-01T09:00:00Z', '2027-01-01T10:00:00Z'];
    const moments = new LettersSeen([['a', 'INBOX:1'], ['b', 'INBOX:2']], [['a', 'INBOX:1', nine]]);
    expect([moments.has('a', 'INBOX:1', nine), moments.has('a', 'INBOX:1', ten), moments.has('a', 'INBOX:1'), moments.has('b', 'INBOX:2', ten)]).toEqual([true, false, true, true]);
  });
});

describe('the letters a listing names under one key', () => {
  it('are those with a number each, named once, and only where there are more', () => {
    const letters = [
      { key: 'a', at: '1' },
      { key: 'b', at: '2' },
      { key: 'a', at: '3' },
      { key: 'a', at: '1' },
      { key: 'c', at: undefined },
      { key: 'c', at: '4' },
      { key: undefined, at: '5' },
    ];
    const several = severalUnderOneKey(letters, ({ key }) => key, ({ at }) => at);
    expect([...several].map(([key, all]) => [key, all.map(({ at }) => at)])).toEqual([['a', ['1', '3']]]);
  });
});

describe('a folder that is called Drafts', () => {
  it('is known in the languages of the people who come here, wherever it lies', () => {
    for (const path of ['Drafts', 'INBOX.Concepten', 'Mail/Entwürfe', 'DRAFTS', 'Archive\\Brouillons']) expect(isCalledDrafts(path), path).toBe(true);
    for (const path of ['INBOX', 'Drafts of 2019', 'My drafts', '']) expect(isCalledDrafts(path), path).toBe(false);
  });
});

it('the number that an earlier release wrote is not believed where the copies say different things', async () => {
  const rows = [row('one', { sourceRef: 'INBOX:4' }), place('Sent', 'two', { sourceRef: 'Sent:2' })];
  expect(await whose(rows, { at: 'INBOX:4', says: 'two' }, { numbersHold: () => false, inDoubt: true })).toEqual({ is: 'copy of two', held: ['one', 'two'] });
  expect(await whose(rows, { at: 'INBOX:4', says: 'one' }, { numbersHold: () => false, inDoubt: true })).toEqual({ is: 'copy of one', held: ['one'] });
  expect(await whose(rows, { at: 'INBOX:4', says: 'two' }, { numbersHold: () => false }), 'and it is where that is asked no more').toEqual({ is: 'ordinary', held: [] });
});

it('one moment is one moment, whichever way a server writes it, and a second makes another one', () => {
  expect(atAnotherMoment('2027-01-01T09:00:00Z', '2027-01-01T10:00:00.400+01:00')).toBe(false);
  expect(atAnotherMoment('2027-01-01T09:00:00Z', '2027-01-01T09:00:01Z')).toBe(true);
});
