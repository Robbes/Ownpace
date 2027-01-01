// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHETHER WHAT STANDS THERE IS ANOTHER FILE (`isAnotherFile`, 0058 T23; the owner, 2027-01-01).
 *
 * *Another file has its name* is read by somebody who is about to empty the old account, and so is *Yours already*. So yes is
 * said of what is known alone, and what is asked for it costs no more than it must: a file that was copied before, by us or
 * by its owner, is told by its size and its date.
 */
import { describe, expect, it } from 'vitest';
import { docx } from '../../connectors/src/__testing__/a-rendered-document.ts';
import { FINGERPRINT_OF_NOTHING } from './fingerprint-scheme.ts';
import { asItsRowHasIt, byItsParts, bySizeAndDate, isAnotherFile, READ_TO_COMPARE_UP_TO_BYTES, type FileToPlace } from './a-name-that-is-taken.ts';
import type { WhatStandsThere } from './ports.ts';

const MORNING = new Date('2026-04-01T09:00:00.400Z');
const SAME_SECOND = new Date('2026-04-01T09:00:00Z');
const LATER = new Date('2026-04-01T09:00:01Z');

async function ask(ours: Partial<FileToPlace>, theirs: Partial<WhatStandsThere> & { readonly says?: string | undefined }) {
  const read: string[] = [];
  const another = await isAnotherFile(
    { sizeBytes: 100, date: MORNING, hash: async () => { read.push('ours'); return 'aa'; }, ...ours },
    { sizeBytes: 100, date: LATER, hash: async (scheme) => { read.push(`theirs by ${scheme}`); return theirs.says; }, ...theirs },
  );
  return { another, read };
}

describe('another file, or the same one', () => {
  it('is another one where it is not as large, and nothing is read for that', async () => {
    expect(await ask({}, { sizeBytes: 101, says: 'aa' })).toEqual({ another: true, read: [] });
    expect(await ask({ sizeBytes: 0 }, { sizeBytes: 1, date: SAME_SECOND })).toEqual({ another: true, read: [] });
  });

  it('is the same one where it is as large and of the same second, and nothing is read for that', async () => {
    expect(await ask({}, { date: SAME_SECOND, says: 'bb' })).toEqual({ another: false, read: [] });
  });

  it('is told by what it says where the date does not tell', async () => {
    expect(await ask({}, { says: 'bb' })).toEqual({ another: true, read: ['theirs by bytes', 'ours'] });
    expect(await ask({}, { says: 'aa' })).toEqual({ another: false, read: ['theirs by bytes', 'ours'] });
    expect((await ask({ date: undefined }, { says: 'bb' })).another).toBe(true);
    expect((await ask({}, { date: undefined, says: 'bb' })).another).toBe(true);
  });

  it.each([
    ['the new account does not say how large it is', { sizeBytes: undefined, says: 'bb' }, {}],
    ['it says so with a number that is none', { sizeBytes: -1, says: 'bb' }, {}],
    ['nobody knows how large ours is', { says: 'bb' }, { sizeBytes: undefined }],
    ['it cannot be read', { says: undefined }, {}],
    ['the two are fingerprints of another kind', { says: 'zip1:bb' }, {}],
  ])('is taken for the same one where %s', async (_when, theirs, ours) => {
    expect((await ask(ours, theirs)).another).toBe(false);
  });

  it('is not said where the server does not answer right now: that is thrown, and the next pass asks again', async () => {
    await expect(ask({}, { hash: () => Promise.reject(new Error('503')) })).rejects.toThrow('503');
  });

  it('is asked of a row that has the file on record, without the file', async () => {
    const there = (says: string | undefined, sizeBytes = 100) => ({ sizeBytes, date: LATER, hash: async () => says });
    const row = { sizeBytes: 100, contentHash: 'aa' };
    expect(await isAnotherFile(asItsRowHasIt(row), there('aa'))).toBe(false);
    expect(await isAnotherFile(asItsRowHasIt(row), there('bb'))).toBe(true);
    expect(await isAnotherFile(asItsRowHasIt(row), there('aa', 101))).toBe(true);
    // One that never had the bytes says nothing of them. One of a stream that was not counted has its size alone (0058 T24).
    expect(await isAnotherFile(asItsRowHasIt({ sizeBytes: 100, contentHash: '' }), there('bb', 101))).toBe(false);
    const ofAStream = { sizeBytes: 100, contentHash: FINGERPRINT_OF_NOTHING };
    expect(await isAnotherFile(asItsRowHasIt(ofAStream), there('bb'))).toBe(false);
    expect(await isAnotherFile(asItsRowHasIt(ofAStream), there('bb', 101))).toBe(true);
    expect(await isAnotherFile(asItsRowHasIt({ sizeBytes: 0, contentHash: FINGERPRINT_OF_NOTHING }), there('bb', 0))).toBe(true);
  });

  it('is called by its size and its date, where the server has no better word', () => {
    expect(bySizeAndDate({ sizeBytes: 100, date: LATER })).toBe('100 bytes, 2026-04-01T09:00:01.000Z');
    expect(bySizeAndDate({})).toBe('? bytes, no date');
  });

  it('is not read where it is large', async () => {
    expect(await ask({ sizeBytes: READ_TO_COMPARE_UP_TO_BYTES + 1 }, { sizeBytes: READ_TO_COMPARE_UP_TO_BYTES + 1, says: 'bb' })).toEqual({ another: false, read: [] });
    expect((await ask({ sizeBytes: READ_TO_COMPARE_UP_TO_BYTES }, { sizeBytes: READ_TO_COMPARE_UP_TO_BYTES, says: 'bb' })).another).toBe(true);
  });

  it('a document that was made for us is told by its parts, for it has another size each time', async () => {
    const exported = { byItsParts: () => 'zip1:aa' };
    const theirs = (parts: string | undefined, says: string | undefined, more: Partial<WhatStandsThere> = {}) => {
      const read: string[] = [];
      return { read, sizeBytes: 104, date: LATER, hash: async (scheme: string) => (read.push(scheme), scheme === 'bytes' ? says : parts), ...more };
    };
    const asked = async (...[parts, says, more]: Parameters<typeof theirs>) => {
      const there = theirs(parts, says, more);
      return { another: await isAnotherFile({ sizeBytes: 100, date: MORNING, hash: async () => 'aa', ...exported }, there as never), read: there.read };
    };
    expect(await asked('zip1:aa', 'cc')).toEqual({ another: false, read: ['container-parts'] });
    expect(await asked('zip1:bb', 'cc')).toEqual({ another: true, read: ['container-parts'] });
    // What somebody made there by hand can be no such document at all, or an empty file, or one that nobody can read.
    expect(await asked(undefined, 'cc')).toEqual({ another: true, read: ['container-parts', 'bytes'] });
    expect((await asked(undefined, undefined)).another).toBe(false);
    expect(await asked('zip1:bb', 'cc', { date: SAME_SECOND })).toEqual({ another: false, read: [] });
  });

  it('and one that has no parts, as a PDF, by its date or its bytes', async () => {
    const pdf = { byItsParts: () => undefined };
    expect(await ask(pdf, { sizeBytes: 104, says: 'bb' })).toEqual({ another: true, read: ['theirs by bytes', 'ours'] });
    expect((await ask(pdf, { sizeBytes: 104, says: 'aa' })).another).toBe(false);
    expect(await ask(pdf, { sizeBytes: 104, says: 'bb', date: SAME_SECOND })).toEqual({ another: false, read: [] });
  });

  it('is asked that way of what was made for us alone', () => {
    const content = new TextEncoder().encode('no container');
    expect(byItsParts({ content })).toBeUndefined();
    expect(byItsParts({ content, madeForUs: true })?.()).toBeUndefined();
    expect(byItsParts({ content: docx('the plan', 1), madeForUs: true })?.()).toBe(byItsParts({ content: docx('the plan', 2), madeForUs: true })?.());
  });
});
