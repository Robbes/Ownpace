// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHETHER WHAT STANDS THERE IS ANOTHER FILE (`isAnotherFile`, 0058 T23; the owner, 2027-01-01).
 *
 * *Another file has its name* is read by somebody who is about to empty the old account, and so is *Yours already*. So yes is
 * said of what is known alone, and what is asked for it costs no more than it must: a file that was copied before, by us or
 * by its owner, is told by its size and its date.
 */
import { describe, expect, it, vi } from 'vitest';
import { docx, storedZip } from '../../connectors/src/__testing__/a-rendered-document.ts';
import { asItsRowHasIt, asItWasMadeForUs, bySizeAndDate, isAnotherFile, READ_TO_COMPARE_UP_TO_BYTES, whoHasTheName, type FileToPlace, type MadeForUs } from './a-name-that-is-taken.ts';
import type { RawFileItem } from './file.ts';
import { FINGERPRINT_OF_NOTHING } from './fingerprint-scheme.ts';
import { fileContentHash } from './hash.ts';
import type { WhatStandsThere } from './ports.ts';

const MORNING = new Date('2026-04-01T09:00:00.400Z');
const SAME_SECOND = new Date('2026-04-01T09:00:00Z');
const LATER = new Date('2026-04-01T09:00:01Z');
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const [OURS, THEIRS] = [bytes('rent 900'), bytes('rent 950')];

type Theirs = Partial<Omit<WhatStandsThere, 'read'>> & { readonly says?: Uint8Array | undefined };
/** What is said, and what was read for it. */
async function ask(ours: Partial<FileToPlace>, theirs: Theirs) {
  const read: string[] = [];
  const another = await isAnotherFile(
    { sizeBytes: 8, date: MORNING, hash: async () => (read.push('ours'), fileContentHash(OURS)), ...ours },
    { sizeBytes: 8, date: LATER, read: async () => (read.push('theirs'), theirs.says), ...theirs },
  );
  return { another, read };
}

describe('another file, or the same one', () => {
  it('is another one where it is not as large, and nothing is read for that', async () => {
    expect(await ask({}, { sizeBytes: 9, says: OURS })).toEqual({ another: true, read: [] });
    expect(await ask({ sizeBytes: 0 }, { sizeBytes: 1, date: SAME_SECOND })).toEqual({ another: true, read: [] });
  });

  it('is the same one where it is as large and of the same second, and nothing is read for that', async () => {
    expect(await ask({}, { date: SAME_SECOND, says: THEIRS })).toEqual({ another: false, read: [] });
  });

  it('is told by what it says where the date does not tell', async () => {
    expect(await ask({}, { says: THEIRS })).toEqual({ another: true, read: ['theirs', 'ours'] });
    expect(await ask({}, { says: OURS })).toEqual({ another: false, read: ['theirs', 'ours'] });
    expect((await ask({ date: undefined }, { says: THEIRS })).another).toBe(true);
    expect((await ask({}, { date: undefined, says: THEIRS })).another).toBe(true);
  });

  it.each<[string, Theirs, Partial<FileToPlace>]>([
    ['the new account does not say how large it is', { sizeBytes: undefined, says: THEIRS }, {}],
    ['it says so with a number that is none', { sizeBytes: -1, says: THEIRS }, {}],
    ['nobody knows how large ours is', { says: THEIRS }, { sizeBytes: undefined }],
    ['it cannot be read', { says: undefined }, {}],
    ['ours has a fingerprint of another kind', { says: THEIRS }, { hash: async () => 'zip1:aa' }],
    ['ours has none', { says: THEIRS }, { hash: async () => undefined }],
  ])('is taken for the same one where %s', async (_when, theirs, ours) => {
    expect((await ask(ours, theirs)).another).toBe(false);
  });

  it('is not read where it is large', async () => {
    const large = READ_TO_COMPARE_UP_TO_BYTES;
    expect(await ask({ sizeBytes: large + 1 }, { sizeBytes: large + 1, says: THEIRS })).toEqual({ another: false, read: [] });
    expect((await ask({ sizeBytes: large }, { sizeBytes: large, says: THEIRS })).another).toBe(true);
  });

  it('is not said where the server does not answer right now: that is thrown', async () => {
    const busy = { sizeBytes: 8, date: LATER, read: () => Promise.reject(new Error('503')) };
    await expect(isAnotherFile({ sizeBytes: 8, hash: async () => 'aa' }, busy)).rejects.toThrow('503');
  });

  it('and a writer then says nothing, so that nothing fails for it, and the next pass asks', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const raw = { item: { path: 'Tax/rent of Anna.xls' }, content: OURS } as RawFileItem;
    const asked = (there: () => Promise<WhatStandsThere | undefined>) => whoHasTheName(raw, 'Copied/Tax/rent of Anna.xls', async () => fileContentHash(OURS), there);
    const there = (read: WhatStandsThere['read']): WhatStandsThere => ({ is: 'theirs, of today', sizeBytes: 8, date: LATER, read });
    expect(await asked(async () => there(async () => THEIRS))).toEqual({ nameTaken: 'theirs, of today' });
    expect(await asked(async () => there(async () => OURS))).toEqual({ nameTaken: false });
    expect(await asked(async () => undefined)).toEqual({});
    expect(warned).not.toHaveBeenCalled();
    const busy = () => Promise.reject(new Error('PROPFIND on Copied/Tax/rent of Anna.xls failed: 503'));
    expect(await asked(busy)).toEqual({});
    expect(await asked(async () => there(busy))).toEqual({});
    // The operator's log says why, and not which file it is (0168).
    expect(warned).toHaveBeenCalledTimes(2);
    for (const [line] of warned.mock.calls) expect(line).toMatch(/so the next pass does: PROPFIND on (?!.*Anna).*failed: 503/);
    warned.mockRestore();
  });

  it('is asked of a row that has the file on record, without the file', async () => {
    const there = (says: Uint8Array | undefined, sizeBytes = 8) => ({ sizeBytes, date: LATER, read: async () => says });
    const row = { sizeBytes: 8, contentHash: fileContentHash(OURS) };
    expect(await isAnotherFile(asItsRowHasIt(row), there(OURS))).toBe(false);
    expect(await isAnotherFile(asItsRowHasIt(row), there(THEIRS))).toBe(true);
    expect(await isAnotherFile(asItsRowHasIt(row), there(OURS, 9))).toBe(true);
    // One that never had the bytes says nothing of them. One of a stream that was not counted has its size alone (0058 T24).
    expect(await isAnotherFile(asItsRowHasIt({ sizeBytes: 8, contentHash: '' }), there(THEIRS, 9))).toBe(false);
    const ofAStream = { sizeBytes: 8, contentHash: FINGERPRINT_OF_NOTHING };
    expect(await isAnotherFile(asItsRowHasIt(ofAStream), there(THEIRS))).toBe(false);
    expect(await isAnotherFile(asItsRowHasIt(ofAStream), there(THEIRS, 9))).toBe(true);
    // A file without content has that fingerprint by right.
    expect(await isAnotherFile(asItsRowHasIt({ sizeBytes: 0, contentHash: FINGERPRINT_OF_NOTHING }), there(new Uint8Array(0), 0))).toBe(false);
  });

  it('is called by its size and its date, where the server has no better word', () => {
    expect(bySizeAndDate({ sizeBytes: 100, date: LATER })).toBe('100 bytes, 2026-04-01T09:00:01.000Z');
    expect(bySizeAndDate({})).toBe('? bytes, no date');
  });
});

describe('a document that was made for us', () => {
  const raw = (path: string, content: Uint8Array, madeForUs?: true): Pick<RawFileItem, 'item' | 'content' | 'madeForUs'> => ({ item: { path } as RawFileItem['item'], content, ...(madeForUs ? { madeForUs } : {}) });
  /** Ours, exported as a file of this name, against what stands there. */
  const asked = async (name: string, ours: Uint8Array, theirs: Uint8Array | undefined, more: Partial<WhatStandsThere> = {}) => {
    let read = 0;
    const there = { sizeBytes: theirs?.byteLength, date: LATER, read: async () => ((read += 1), theirs), ...more };
    const another = await isAnotherFile({ sizeBytes: ours.byteLength, date: MORNING, hash: async () => fileContentHash(ours), madeForUs: asItWasMadeForUs(raw(name, ours, true)) }, there);
    return { another, read };
  };
  /** ADR-0046: what moves in a deck on each export, beside its slides, which do not. */
  const deck = (slide: string, draw: number | string) =>
    storedZip({ 'ppt/slides/slide1.xml': slide, 'ppt/_rels/presentation.xml.rels': `rel ${draw}`, 'ppt/theme/theme1.xml': `theme ${draw}` });

  it('is told by its parts, for it has other bytes each time', async () => {
    expect(await asked('Plan.docx', docx('the plan', 1), docx('the plan', 2))).toEqual({ another: false, read: 1 });
    expect(await asked('Plan.docx', docx('the plan', 1), docx('the PLAN', 2))).toEqual({ another: true, read: 1 });
    expect(await asked('Plan.docx', docx('the plan', 1), docx('the PLAN', 2), { date: SAME_SECOND })).toEqual({ another: false, read: 0 });
  });

  it('one part more or less is another document, and a comment to the whole container is none', async () => {
    const [one, two] = [storedZip({ 'a.xml': 'a', 'b.xml': 'b' }), storedZip({ 'a.xml': 'a', 'b.xml': 'b', 'c.xml': '' })];
    expect((await asked('Plan.docx', one, two)).another).toBe(true);
    expect((await asked('Plan.docx', two, one)).another).toBe(true);
    expect((await asked('Plan.docx', one, storedZip({ 'b.xml': 'b', 'a.xml': 'a' }))).another).toBe(false);
  });

  it('a deck has some other parts on each export, and is the same one where only those differ', async () => {
    expect((await asked('Talk.pptx', deck('the talk', 1), deck('the talk', 99))).another).toBe(false);
    // Another slide is proof, however small the change. So is another length, where it is more than was ever measured.
    expect((await asked('Talk.pptx', deck('The price is 900.', 1), deck('The price is 950.', 99))).another).toBe(true);
    expect((await asked('Talk.pptx', deck('the talk', 1), deck('the talk', '9'.repeat(40)))).another).toBe(true);
    // And in any other kind of document each part is proof.
    expect((await asked('Talk.odp', deck('the talk', 1), deck('the talk', 2))).another).toBe(true);
  });

  it('knows the parts that were measured to move, and no others', () => {
    const moving = (name: string, parts: string[]) => parts.filter((part) => asItWasMadeForUs(raw(name, OURS, true))!.moves(part));
    const parts = ['ppt/slides/slide1.xml', 'ppt/_rels/presentation.xml.rels', 'ppt/theme/theme2.xml', 'docProps/app.xml', 'content.xml', 'settings.xml', 'word/settings.xml'];
    expect(moving('Talk.PPTX', parts)).toEqual(['ppt/_rels/presentation.xml.rels', 'ppt/theme/theme2.xml']);
    expect(moving('Plan.odt', parts)).toEqual(['settings.xml']);
    for (const name of ['Plan.docx', 'Budget.xlsx', 'Budget.ods', 'Talk.odp', 'Plan.pdf']) expect(moving(name, parts), name).toEqual([]);
  });

  it('is another one than what has no parts at all: an empty file, or one with a password on it', async () => {
    expect((await asked('Plan.docx', docx('the plan', 1), new Uint8Array(0))).another).toBe(true);
    expect((await asked('Plan.docx', docx('the plan', 1), bytes('no container'))).another).toBe(true);
    // Unless nobody can read that.
    expect((await asked('Plan.docx', docx('the plan', 1), undefined, { sizeBytes: 4000 })).another).toBe(false);
  });

  it('is told by its bytes where it has no parts itself, as a PDF', async () => {
    expect((await asked('Plan.pdf', bytes('%PDF 1'), bytes('%PDF 2'))).another).toBe(true);
    expect((await asked('Plan.pdf', bytes('%PDF 1'), bytes('%PDF 1'))).another).toBe(false);
  });

  it('is another one than a file that is too large to read', async () => {
    expect(await asked('Plan.docx', docx('the plan', 1), undefined, { sizeBytes: READ_TO_COMPARE_UP_TO_BYTES + 1 })).toEqual({ another: true, read: 0 });
  });

  it('is asked that way of what was made for us alone', () => {
    expect(asItWasMadeForUs(raw('Plan.docx', docx('the plan', 1)))).toBeUndefined();
    const parts = (content: Uint8Array): ReturnType<MadeForUs['parts']> => asItWasMadeForUs(raw('Plan.docx', content, true))!.parts();
    expect([...parts(docx('the plan', 1))!.keys()]).toEqual(['word/document.xml']);
    expect(parts(bytes('no container'))).toBeUndefined();
  });
});
