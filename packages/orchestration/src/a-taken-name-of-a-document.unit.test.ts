// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A DOCUMENT THAT GOOGLE RENDERS FOR US, UNDER A NAME THAT IS TAKEN (0058 T23; 2027-01-01).
 *
 * A Google Doc has no bytes of its own. It is exported for us, and that is another file each time, with the same words in it. So
 * whether the one in the new account is this document is told by its parts, and a PDF, which has none, by its date or its
 * bytes. And a row cannot tell it at all: it has the fingerprint of one export. Then the pass holds the document itself
 * against what stands there.
 *
 * Nothing changes for a document whose name is free. Its copy is held against the bytes that were sent, by the check before
 * the switch, as it was.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { containerContentHash, fileContentHash } from '@openmig/shared';
import { docx, storedZip } from '../../connectors/src/__testing__/a-rendered-document.ts';
import { bytes, clean, down, migration, newAccount, oldAccount, OTHER, q, SPRING, TENANT, up } from './__testing__/accounts-with-files.ts';

beforeAll(up, 120_000);
afterAll(down);
beforeEach(async () => {
  vi.restoreAllMocks();
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  await clean();
});

it('the same document twice is other bytes, as large, and the same parts', () => {
  const [one, two] = [docx('the plan', 1), docx('the plan', 2)];
  expect(one.byteLength).toBe(two.byteLength);
  expect(fileContentHash(one)).not.toBe(fileContentHash(two));
  expect(containerContentHash(one)).toBe(containerContentHash(two));
});

describe('a migration made anew, over the copies of Google Docs that the one before it made', () => {
  it('a copy from before copies got the date of their file is that very document still', async () => {
    let time = 0;
    const [from, to] = [oldAccount({ renders: () => docx('the plan', (time += 1)) }), newAccount()];
    from.put('Plan.docx', 'the plan', SPRING);
    // What an earlier release wrote, dated the day it was made (0058 T12 is of 2026-12-31).
    to.put('Plan.docx', docx('the plan', 99), new Date('2026-09-22T10:00:00Z'));
    const anew = migration(from, to, OTHER);
    await anew.pass();
    expect(await anew.list()).toEqual({ 'Plan.docx': 'yours' });
  });
});

describe('a Google document that is not in the new account, for another file has its name', () => {
  it('exported as a PDF, where another PDF stands', async () => {
    const [from, to] = [oldAccount({ renders: () => bytes('%PDF-1.7 the plan of this year, with all that is new in it') }), newAccount()];
    from.put('Plan.pdf', 'the plan', SPRING);
    to.put('Plan.pdf', '%PDF-1.4 a plan of five years ago');
    const one = migration(from, to);
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(to.says('Plan.pdf')).toBe('%PDF-1.4 a plan of five years ago');
    expect(await one.list()).toEqual({ 'Plan.pdf': 'name-taken' });
  });

  it.each([
    ['an empty file, as a Nextcloud makes one for a new document', ''],
    ['a document with a password on it, which is no zip file', `\u00d0\u00cf\u0011\u00e0 ${'x'.repeat(4000)}`],
  ])('exported as a document, where %s stands', async (_what, theirs) => {
    const [from, to] = [oldAccount({ renders: () => docx('the plan of this year', 1) }), newAccount()];
    from.put('Plan.docx', 'the plan', SPRING);
    to.put('Plan.docx', theirs);
    const one = migration(from, to);
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(await one.list()).toEqual({ 'Plan.docx': 'name-taken' });
  });
});

/** As the release before this one wrote the row of what it found there: the id alone, and the fingerprint of one export. */
const asBefore = (exported: Uint8Array) =>
  q(`UPDATE item SET target_ref = jsonb_build_object('id', target_ref->>'id'), content_hash = $2 WHERE tenant_id = $1`, [TENANT, fileContentHash(exported)]);

describe('what an earlier release found under the name of a Google document', () => {
  it('is told where it is another document, and then nothing more is read for it', async () => {
    let time = 0;
    const [from, to] = [oldAccount({ renders: () => docx('the plan of this year', (time += 1)) }), newAccount()];
    from.put('Plan.docx', 'the plan', SPRING);
    to.put('Plan.docx', docx('the plan of years ago', 99), new Date('2026-09-22T10:00:00Z'));
    const one = migration(from, to);
    await one.pass();
    await asBefore(docx('the plan of this year', 1));
    await one.pass();
    expect(await one.list()).toEqual({ 'Plan.docx': 'name-taken' });
    const read = from.fetched.length;
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(from.fetched).toHaveLength(read);
  });

  it('is asked about no more once the old account has it no more, also after the switch', async () => {
    const [from, to] = [oldAccount({ tells: 'what changed', renders: () => docx('the plan of this year', 1) }), newAccount()];
    from.put('Work/Plan.docx', 'the plan', SPRING);
    from.put('Work/Budget.docx', 'the budget', SPRING);
    to.folders.add('Work');
    to.put('Work/Plan.docx', docx('the plan of years ago', 99), new Date('2026-09-22T10:00:00Z'));
    const one = migration(from, to);
    await one.pass();
    await asBefore(docx('the plan of this year', 2));
    from.throwAway('Work/Plan.docx');
    for (let passes = 0; passes < 2; passes += 1) await one.pass('after the switch');
    from.readInFull.length = 0;
    for (let passes = 0; passes < 3; passes += 1) await one.pass('after the switch');
    expect(from.readInFull.filter((folder) => folder !== '')).toEqual([]);
  });
});

describe('a Google document that is in the new account, whole', () => {
  it('found there by the release before this one, which kept the fingerprint of the whole export', async () => {
    let time = 0;
    const [from, to] = [oldAccount({ renders: () => docx('the plan', (time += 1)) }), newAccount()];
    from.put('Plan.docx', 'the plan', SPRING);
    to.put('Plan.docx', docx('the plan', 99), new Date('2026-09-22T10:00:00Z'));
    const anew = migration(from, to, OTHER);
    await anew.pass();
    // As that release wrote the row: the id alone, and the sha256 of the bytes of its export.
    await q(`UPDATE item SET target_ref = '{"id": "Plan.docx"}'::jsonb, content_hash = $2 WHERE tenant_id = $1`, [TENANT, fileContentHash(docx('the plan', 1))]);
    for (let passes = 0; passes < 3; passes += 1) await anew.pass();
    expect(await anew.list()).toEqual({ 'Plan.docx': 'yours' });
  });

  it('copied by us: the check before the switch compares it, as it did until now', async () => {
    let time = 0;
    const [from, to] = [oldAccount({ renders: () => docx('the plan', (time += 1)) }), newAccount()];
    for (const name of ['Plan.docx', 'Budget.xlsx', 'Talk.pptx']) from.put(name, name, SPRING);
    const one = migration(from, to);
    expect(await one.pass()).toMatchObject({ created: 3 });
    const said = await one.check();
    expect(said.files).toMatchObject({ checksumMatches: 3, checksumUnavailable: 0 });
    expect(said.contentEvidence).toBe('checked');
  });
});

describe('ordinary documents of a Google Drive, with no name taken at all', () => {
  it('changed there, and written again here: the check before the switch compares them, as it did until now', async () => {
    let time = 0;
    const texts = new Map<string, string>();
    const [from, to] = [oldAccount({ renders: (path) => docx(texts.get(path)!, (time += 1)) }), newAccount()];
    const write = (text: string) => {
      for (const name of ['Plan.docx', 'Budget.xlsx', 'Talk.pptx']) {
        texts.set(name, `${text} of ${name}`);
        from.put(name, text, SPRING);
      }
    };
    write('the first text');
    const one = migration(from, to);
    expect(await one.pass()).toMatchObject({ created: 3 });
    expect((await one.check()).files).toMatchObject({ checksumMatches: 3, checksumUnavailable: 0 });
    write('the second text');
    expect(await one.pass()).toMatchObject({ updated: 3 });
    const said = await one.check();
    expect({ compared: said.files!.checksumMatches, without: said.files!.checksumUnavailable, evidence: said.contentEvidence }).toEqual({ compared: 3, without: 0, evidence: 'checked' });
  });
});

/**
 * ADR-0046, measured 2026-09-16: of one deck that nobody touched, five draws of the .pptx differ in
 * ppt/_rels/presentation.xml.rels, two more .rels, ppt/theme/theme1.xml and theme2.xml. No slide ever does.
 */
const deck = (slides: string, draw: number) =>
  storedZip({ 'ppt/slides/slide1.xml': slides, 'ppt/_rels/presentation.xml.rels': `rel ${draw}`, 'ppt/theme/theme1.xml': `theme ${draw}` });

it('a deck of Google Slides has other parts on each export', () => {
  expect(containerContentHash(deck('the talk', 1))).toMatch(/^zip1:/);
  expect(containerContentHash(deck('the talk', 1))).not.toBe(containerContentHash(deck('the talk', 2)));
});

describe('a deck of Google Slides that is in the new account, whole', () => {
  it('copied by an earlier migration, from before copies got the date of their file', async () => {
    let draw = 0;
    const [from, to] = [oldAccount({ renders: () => deck('the talk', (draw += 1)) }), newAccount()];
    from.put('Talk.pptx', 'the talk', SPRING);
    to.put('Talk.pptx', deck('the talk', 99), new Date('2026-09-22T10:00:00Z'));
    const anew = migration(from, to, OTHER);
    await anew.pass();
    expect(await anew.list()).toEqual({ 'Talk.pptx': 'yours' });
  });

  it('put there by its owner, as the report asks them to: it is missed no more', async () => {
    let draw = 0;
    const [from, to] = [oldAccount({ renders: () => deck('the talk', (draw += 1)) }), newAccount()];
    from.put('Talk.pptx', 'the talk', SPRING);
    to.put('Talk.pptx', bytes('another talk of theirs'));
    const one = migration(from, to);
    await one.pass();
    expect(await one.list()).toEqual({ 'Talk.pptx': 'name-taken' });
    // File, Download, Microsoft PowerPoint. And then put over the one that stands there.
    to.put('Talk.pptx', deck('the talk', 77), new Date('2026-12-30T10:00:00Z'));
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect((await one.report()).notCopied).toBeUndefined();
    expect(await one.list()).toEqual({ 'Talk.pptx': 'yours' });
  });
});

describe('a Google document of some kilobytes, where a file of eleven megabytes has its name', () => {
  it.each(['Talk.pptx', 'Plan.pdf'])('%s is not in the new account, and that is told', async (name) => {
    const [from, to] = [oldAccount({ renders: () => docx('the talk as it is now, in Google Slides', 1) }), newAccount()];
    from.put(name, 'the talk', SPRING);
    // The PowerPoint that it was once made from, with its pictures.
    to.put(name, new Uint8Array(11 * 1024 * 1024).fill(7), new Date('2024-03-01T10:00:00Z'));
    const one = migration(from, to);
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(await one.list()).toEqual({ [name]: 'name-taken' });
  });
});

describe('a deck of Google Slides with a small edit', () => {
  it('its owner brought it by hand, and then changed the price in the old account: the new one has an older version, and that is told', async () => {
    let [draw, slide] = [0, 'The price is 900 euro.'];
    const [from, to] = [oldAccount({ renders: () => deck(slide, (draw += 1)) }), newAccount()];
    from.put('Offer.pptx', slide, SPRING);
    to.put('Offer.pptx', deck(slide, 99), new Date('2026-09-22T10:00:00Z'));
    const one = migration(from, to);
    await one.pass();
    expect(await one.list()).toEqual({ 'Offer.pptx': 'yours' });
    slide = 'The price is 950 euro.';
    from.put('Offer.pptx', slide, '2026-10-01T09:00:00.000Z');
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(new TextDecoder().decode(to.files.get('Offer.pptx')!.bytes)).toContain('900');
    expect(await one.list()).toEqual({ 'Offer.pptx': 'name-taken' });
  });
});
