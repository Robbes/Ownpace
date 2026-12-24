// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE LINE A STATUS ROW CARRIES FOR A FOLDER THE PASS COULD NOT LIST
 * (2026-09-29; workplan 0055 T3 (e), the owner's "2a").
 *
 * One builder for both editions, so the appliance and the managed worker say
 * the same thing. What it must say is what the owner chose: which folder, what
 * the source answered, that the next pass asks again, and that nothing in it
 * is counted as deleted meanwhile. And since 2026-12-24 which side it was: a
 * folder the destination would not make is left out the same way.
 */

import { describe, it, expect } from 'vitest';
import {
  UNREAD_NOTE_NAMES,
  UNREAD_NOTE_PREFIX,
  isAboutOneFolder,
  leftOutInTheLog,
  unreadCollectionsNote,
  wouldNotMakeIt,
  type UnreadCollection,
} from './unread-collections.ts';
import { classifyFailure } from './failure-category.ts';
import { loggableWords } from './loggable-error.ts';
import { statedFailureCategoryOf, withFailureCategory } from './stated-failure-category.ts';

const DROPBOX_500 = 'Dropbox answered 500 on files/list_folder: unexpected error occurred';

const unread = (name: string, over: Partial<UnreadCollection> = {}): UnreadCollection => ({
  collection: `/${name}`,
  name,
  error: DROPBOX_500,
  errorWithoutNames: DROPBOX_500,
  category: 'unknown',
  reference: 'aaaa1111',
  ...over,
});

describe('the note for collections a pass could not list', () => {
  it('is nothing when every collection was listed, which is what clears an earlier one', () => {
    expect(unreadCollectionsNote('file', [])).toBeUndefined();
  });

  it('names the one folder, quotes the source, and says what happens next', () => {
    expect(unreadCollectionsNote('file', [unread('Tax returns 2024')])).toEqual({
      note:
        'Not read on the last pass: the folder "Tax returns 2024". The source answered: ' +
        `${DROPBOX_500}. The next pass asks for it again, and nothing in it is counted as ` +
        'deleted until it is read.',
      category: 'unknown',
      side: 'source',
      reference: 'aaaa1111',
    });
  });

  it('counts several, names them, and carries the first one’s category and reference', () => {
    const said = unreadCollectionsNote('calendar', [
      unread('Team', { error: '403 Forbidden', category: 'source_refused', reference: 'bbbb2222' }),
      unread('Holidays', { reference: 'cccc3333' }),
    ]);
    expect(said).toEqual({
      note:
        'Not read on the last pass: 2 calendars, "Team" and "Holidays". The source answered: ' +
        '403 Forbidden. The next pass asks for them again, and nothing in them is counted as ' +
        'deleted until they are read.',
      category: 'source_refused',
      side: 'source',
      reference: 'bbbb2222',
    });
  });

  const refused = (name: string, over: Partial<UnreadCollection> = {}) =>
    unread(name, { side: 'target', error: 'There are too many mailboxes', category: 'target_full', ...over });

  it('says of one the destination would not make that it was the destination, and what that said', () => {
    expect(unreadCollectionsNote('email', [refused('Photos')])).toEqual({
      note:
        'Not read on the last pass: the folder "Photos". The destination would not make it, and answered: ' +
        'There are too many mailboxes. The next pass asks for it again, and nothing in it is counted as ' +
        'deleted until it is read.',
      category: 'target_full',
      side: 'target',
      reference: 'aaaa1111',
    });
    expect(unreadCollectionsNote('email', [refused('Photos'), refused('Zoo')])?.note).toContain(
      '2 folders, "Photos" and "Zoo". The destination would not make them, and answered: There are too many mailboxes. ',
    );
  });

  it('keeps the two apart when a pass met both, with the side of the first', () => {
    const said = unreadCollectionsNote('email', [refused('A'), unread('B'), refused('C')]);
    expect(said?.note).toContain(
      `3 folders, "A", "B" and "C". The source answered: ${DROPBOX_500}. ` +
        'The destination would not make "A" and "C", and answered: There are too many mailboxes. ',
    );
    expect(said?.side).toBe('target');
  });

  it('lists three with commas and an "and"', () => {
    const said = unreadCollectionsNote('contact', [unread('A'), unread('B'), unread('C')]);
    expect(said?.note).toContain('3 address books, "A", "B" and "C". ');
  });

  it(`names ${UNREAD_NOTE_NAMES} and counts the rest, from the first one past them`, () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const note = (n: number) => unreadCollectionsNote('email', names.slice(0, n).map((x) => unread(x)))?.note;
    expect(note(7)).toContain('7 folders, "A", "B", "C", "D", "E" and 2 more. ');
    expect(note(7)).not.toContain('"F"');
    expect(note(6)).toContain('6 folders, "A", "B", "C", "D", "E" and 1 more. ');
    expect(note(5)).toContain('5 folders, "A", "B", "C", "D" and "E". ');
  });

  it.each([
    ['email', 'the folder'],
    ['file', 'the folder'],
    ['calendar', 'the calendar'],
    ['contact', 'the address book'],
    ['task', 'the task list'],
  ] as const)('calls a %s collection %s', (domain, words) => {
    expect(unreadCollectionsNote(domain, [unread('X')])?.note).toContain(`: ${words} "X". `);
  });

  it('closes the source’s words with one full stop, and says so when it said nothing', () => {
    expect(unreadCollectionsNote('file', [unread('X', { error: 'It broke.' })])?.note).toContain(
      'The source answered: It broke. The next pass',
    );
    expect(unreadCollectionsNote('file', [unread('X', { error: '  ' })])?.note).toContain(
      'The source answered: nothing. The next pass',
    );
  });

  it('always begins the same way, which is how a later pass finds it to clear it', () => {
    for (const n of [1, 2, 9]) {
      const said = unreadCollectionsNote('task', Array.from({ length: n }, (_, i) => unread(`L${i}`)));
      expect(said?.note.startsWith(UNREAD_NOTE_PREFIX)).toBe(true);
    }
    // No LIKE wildcard in it, so the store's `LIKE prefix%` matches only itself.
    expect(UNREAD_NOTE_PREFIX).not.toMatch(/[%_\\]/);
  });
});

describe('what the run’s own log says of them', () => {
  it('counts each side, and says an answer many of them got once', () => {
    const full = { side: 'target', errorWithoutNames: 'There are too many mailboxes', reference: 'dddd4444' } as const;
    const said = leftOutInTheLog([unread('A'), unread('B', full), unread('C', full), unread('D', full)]);

    expect(said.answers).toEqual([
      { error: DROPBOX_500, reference: 'aaaa1111' },
      { error: 'There are too many mailboxes', reference: 'dddd4444' },
    ]);
    expect(said.sentence).toMatch(
      /^1 collection\(s\) could not be listed, .* 3 collection\(s\) could not be made at the destination, .* The rest was copied; /,
    );
  });

  it('says nothing of a side that left none out', () => {
    expect(leftOutInTheLog([unread('A')]).sentence).not.toContain('destination');
    expect(leftOutInTheLog([unread('A', { side: 'target' })]).sentence).not.toContain('listed');
  });
});

describe('a destination’s answer about one folder', () => {
  const filed = (err: Error) => classifyFailure(err.message, 'target', statedFailureCategoryOf(err));

  it('is known by the writer’s mark alone, whatever its words', () => {
    const err = new Error('MKCOL failed for Photos with status 403');
    expect(isAboutOneFolder(err)).toBe(false);
    expect(wouldNotMakeIt(err, [])).toBe(err);
    expect(isAboutOneFolder(err)).toBe(true);
    expect(isAboutOneFolder('MKCOL failed')).toBe(false);
    expect(JSON.stringify(Object.keys(err))).not.toContain('Folder');
  });

  it('is a refusal where its words name no cause, and keeps the cause they or the writer name', () => {
    expect(filed(wouldNotMakeIt(new Error('The IMAP server refused: NO not that one'), []))).toBe('target_refused');
    expect(filed(wouldNotMakeIt(new Error('type: overQuota'), []))).toBe('target_full');
    expect(filed(wouldNotMakeIt(withFailureCategory('format_refused', new Error('not that name')), []))).toBe('format_refused');
  });

  it('keeps the names its writer gave out of the operator’s words', () => {
    const err = wouldNotMakeIt(new Error('no "Tax returns" beside Jansen family'), ['Tax returns', undefined, 'Jansen family']);
    expect(loggableWords(err)).not.toMatch(/Tax|Jansen/);
  });
});
