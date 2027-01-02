// Copyright 2027 The Ownpace authors (Apache-2.0)
/**
 * A NEW FILE UNDER THE NAME OF ONE THAT ITS OWNER CHOSE TO MIGRATE WITHOUT IS A NEW FILE (0058 T28).
 *
 * *big.zip* could not be copied, and its owner pressed *Migrate without this item*. Later there is a new *big.zip* in the same folder. That
 * one was left behind as well, for good, whatever was in it, and nobody was told. The press was for the file that they saw on the list.
 *
 * That one still stays behind, also when it is worked on, and when it comes back after something else had its name. Which of the two it is, the
 * number says that Dropbox, OneDrive, Google Drive and Box give each file, as for a file that was removed here (0058 T26). A Nextcloud gives us
 * none, and there the name stays closed.
 *
 * Nothing is said of the first any more while another file has its name: no list names *big.zip* as not copied with *big.zip* in the new
 * account. Once it is there again, it is said again. (A first version gave another file in the place of one that waits for an answer five tries
 * of its own, and wrote it over the copy of one whose change somebody did without. Both had a file fetched on every pass for ever. A second
 * reading found that.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DropboxFileSource } from '@openmig/connectors';
import { fileNaturalKeyHash, removedFileKeyHash } from '@openmig/shared';
import { MAPPING, numberedFiles, TENANT, withOthers, type Numbered } from './__testing__/numbered-files.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});
const BIG = 'Work/big.zip';
const AFTER_THE_SWITCH = { sourceIsAuthorityOnExistence: false, stillTheAuthority: async () => false };
type Files = ReturnType<typeof numberedFiles>;
const rowOf = async (files: Files, path = BIG) => files.ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash(path));
/** The row of the one that was left behind, once another file has its name. */
const rowOfTheOne = async (files: Files, number = 'id:1') => files.ledger.find(TENANT, MAPPING, 'file', removedFileKeyHash(fileNaturalKeyHash(BIG), number));
/** What the report names as left behind on their choice. */
const named = async (files: Files) =>
  (await files.ledger.listNotCopied(TENANT, MAPPING, { statuses: ['left_behind'], perReason: 9 })).flatMap(({ items }) => items.map(({ displayName }) => displayName));
const migrateWithoutIt = (files: Files) => files.ledger.resolveFailure(TENANT, MAPPING, fileNaturalKeyHash(BIG), 'accept');

/** An account with one file that the new account does not take, which its owner chose to migrate without. The new account would take it by now. */
async function leftBehind(files: Files): Promise<Files> {
  withOthers(files);
  files.put('id:0', 'Work/other.txt', 'another one');
  files.put('id:1', BIG, 'far too large');
  files.refuses.add(BIG);
  await files.pass();
  expect(await migrateWithoutIt(files)).toBe(true);
  files.refuses.clear();
  expect(await files.pass()).toMatchObject({ created: 0, leftBehind: 1 });
  expect([files.holds.has(BIG), (await rowOf(files))!.status]).toEqual([false, 'left_behind']);
  return files;
}

describe.each(['dropbox', 'google', 'onedrive'] as const satisfies ReadonlyArray<Numbered>)('at a provider that numbers its files: %s', (provider) => {
  const given = () => leftBehind(numberedFiles(provider, DropboxFileSource));

  it.each(['a smaller one', 'far too large'])('a new file of that name is copied, also where it says the same (%s)', async (text) => {
    const files = await given();
    files.put('id:2', BIG, text);
    files.throwAway('id:1');
    files.put('id:2', BIG, text);
    expect(await files.pass()).toMatchObject({ created: 1, leftBehind: 0 });
    expect([files.holds.get(BIG), await rowOf(files)]).toMatchObject([text, { status: 'copied', sourceRef: 'id:2' }]);
    // What they chose stays on record, under the name that they saw.
    expect(await rowOfTheOne(files)).toMatchObject({ status: 'left_behind', sourceRef: 'id:1', naturalKey: BIG, lastError: expect.stringContaining('403') });
    expect(await files.pass()).toMatchObject({ created: 0, leftBehind: 0 });
    // And it is asked about by itself when it is thrown away.
    files.throwAway('id:2');
    await files.passes(2);
    expect(await files.deleted()).toEqual([BIG]);
  });

  it('the one that they migrate without stays behind, also when it is worked on', async () => {
    const files = await given();
    files.edit('id:1', 'a bit smaller');
    expect(await files.pass()).toMatchObject({ created: 0, leftBehind: 1 });
    expect([files.holds.has(BIG), (await rowOf(files))!.status]).toEqual([false, 'left_behind']);
  });

  it.each([
    ['is thrown away', (files: Files) => files.throwAway('id:2')],
    ['went to another folder', (files: Files) => files.move('id:2', 'Archive/big.zip')],
  ])('it stays behind too when it comes back after the new file of that name %s', async (_what, leaves) => {
    const files = await given();
    files.throwAway('id:1');
    files.put('id:2', BIG, 'a smaller one');
    await files.pass();
    leaves(files);
    files.put('id:1', BIG, 'far too large');
    expect(await files.pass()).toMatchObject({ leftBehind: 1, updated: 0 });
    await files.pass();
    expect(files.holds.get(BIG)).toBe('a smaller one');
    const [moved, deleted] = [await files.moved(), await files.deleted()];
    expect([...moved, ...deleted]).toEqual([files.holds.has('Archive/big.zip') ? `${BIG} to Archive/big.zip` : BIG]);
  });

  it('a new one that cannot be copied either is asked about by itself, and a third is copied', async () => {
    const files = await given();
    files.throwAway('id:1');
    files.put('id:2', BIG, 'too large as well');
    files.refuses.add(BIG);
    await files.passes(2);
    expect(await rowOf(files)).toMatchObject({ status: 'failed', sourceRef: 'id:2', attemptCount: 2 });
    expect(await migrateWithoutIt(files)).toBe(true);
    files.refuses.clear();
    files.throwAway('id:2');
    files.put('id:3', BIG, 'a small one');
    await files.pass();
    expect([files.holds.get(BIG), (await rowOfTheOne(files))!.status, (await rowOfTheOne(files, 'id:2'))!.status]).toEqual(['a small one', 'left_behind', 'left_behind']);
    // Each of them stays behind when it comes back.
    files.throwAway('id:3');
    for (const number of ['id:1', 'id:2']) {
      files.put(number, BIG, 'far too large');
      expect(await files.pass(), number).toMatchObject({ created: 0, updated: 0, leftBehind: 1 });
      files.throwAway(number);
      await files.pass();
    }
  });

  it('where the pass that lists it first has no time for it, the next one copies it', async () => {
    const files = await given();
    files.throwAway('id:1');
    files.put('id:2', BIG, 'a smaller one');
    await files.passCutOffIn('Work');
    expect(await rowOf(files)).toMatchObject({ status: 'left_behind', sourceRef: 'id:1' });
    await files.pass();
    expect([files.holds.get(BIG), (await rowOf(files))!.sourceRef]).toEqual(['a smaller one', 'id:2']);
  });

  // Its bytes are those of the copy, so only the numbers say that it is not that file. What took the number of this one was asked about no more.
  it('the one that is back takes nobody’s copy for its own, in a pass that has no time for it either', async () => {
    const files = await given();
    files.throwAway('id:1');
    files.put('id:2', BIG, 'far too large');
    await files.pass();
    files.throwAway('id:2');
    files.put('id:1', BIG, 'far too large');
    await files.passCutOffIn('Work');
    expect(await rowOf(files)).toMatchObject({ status: 'copied', sourceRef: 'id:2' });
    await files.passes(4);
    expect(await files.deleted(), 'the copy of what was thrown away is told').toEqual([BIG]);
    // (A OneDrive says once what left, and the pass that was cut off heard it. Nothing is removed for what was only missed.)
    if (provider === 'onedrive') return;
    files.throwAway('id:1');
    await files.passes(3);
    expect(await files.deleteItHereToo(BIG)).toMatchObject({ ok: true });
    files.put('id:3', BIG, 'something new');
    await files.passes(2);
    expect(files.holds.get(BIG)).toBe('something new');
  });

  it('no count and no list speaks of it where another file has its name', async () => {
    const files = await given();
    const said = async () => ({
      behind: await files.ledger.countLeftBehindByDomain(TENANT, MAPPING),
      named: await named(files),
    });
    expect(await said()).toEqual({ behind: { file: 1 }, named: ['big.zip'] });
    files.throwAway('id:1');
    files.put('id:2', BIG, 'too large as well');
    files.refuses.add(BIG);
    await files.pass();
    expect(await said(), 'the second one is on the list of what failed').toEqual({ behind: {}, named: [] });
    expect(await migrateWithoutIt(files)).toBe(true);
    expect(await said(), 'one file is there, and one is left behind').toEqual({ behind: { file: 1 }, named: ['big.zip'] });
    files.refuses.clear();
    files.throwAway('id:2');
    files.put('id:3', BIG, 'a small one');
    await files.pass();
    expect([files.holds.get(BIG), await said()]).toEqual(['a small one', { behind: {}, named: [] }]);
  });

  it('a file in the place of one that waits for an answer waits along, and the answer is about that one', async () => {
    const files = withOthers(numberedFiles(provider, DropboxFileSource));
    files.put('id:1', BIG, 'far too large');
    files.refuses.add(BIG);
    await files.passes(5);
    for (const afterTheSwitch of [{}, AFTER_THE_SWITCH]) {
      const now = afterTheSwitch === AFTER_THE_SWITCH ? 'id:3' : 'id:2';
      files.throwAway(now === 'id:3' ? 'id:2' : 'id:1');
      files.put(now, BIG, `too large as well, ${now}`);
      expect(await files.pass(afterTheSwitch)).toMatchObject({ needsDecision: 1, created: 0 });
      expect(await rowOf(files)).toMatchObject({ status: 'failed', sourceRef: now, attemptCount: 5 });
    }
    // So it holds: that one is not tried again, and the next one is.
    expect(await migrateWithoutIt(files)).toBe(true);
    files.refuses.clear();
    expect(await files.pass(AFTER_THE_SWITCH)).toMatchObject({ created: 0, leftBehind: 1 });
    files.throwAway('id:3');
    files.put('id:4', BIG, 'a small one');
    await files.pass(AFTER_THE_SWITCH);
    expect(files.holds.get(BIG)).toBe('a small one');
  });

  it('a file that is refused pass after pass is fetched five times and no more, also in the place of one that was copied', async () => {
    const files = withOthers(numberedFiles(provider, DropboxFileSource));
    files.put('id:1', BIG, 'the first text');
    await files.pass();
    files.throwAway('id:1');
    files.put('id:2', BIG, 'another, too large');
    files.refuses.add(BIG);
    for (let n = 1; n <= 5; n += 1) expect(await files.pass(), String(n)).toMatchObject({ failed: 1 });
    for (let n = 0; n < 4; n += 1) expect(await files.pass()).toMatchObject({ failed: 0, needsDecision: 1 });
    expect(await migrateWithoutIt(files)).toBe(true);
    files.refuses.clear();
    for (let n = 0; n < 2; n += 1) expect(await files.pass(), 'the press holds').toMatchObject({ failed: 0, updated: 0, leftBehind: 1 });
    expect(files.holds.get(BIG)).toBe('the first text');
  });

  it('after the switch a new file of that name comes along, and the one that they migrate without does not, under that name or another', async () => {
    const files = await given();
    await files.pass(AFTER_THE_SWITCH);
    files.throwAway('id:1');
    files.put('id:2', BIG, 'a smaller one');
    await files.pass(AFTER_THE_SWITCH);
    expect(files.holds.get(BIG)).toBe('a smaller one');
    files.put('id:1', 'Work/big of May.zip', 'far too large');
    expect(await files.pass(AFTER_THE_SWITCH)).toMatchObject({ created: 0, leftBehind: 1 });
    expect(files.holds.has('Work/big of May.zip')).toBe(false);
    // It is there, and it is not in the new account. So it is named again, and as what it is called now.
    expect(await named(files)).toEqual(['big of May.zip']);
    expect(await files.pass(AFTER_THE_SWITCH)).toMatchObject({ created: 0, leftBehind: 1 });
  });

  // The switch was undone, and the first one went back to its name, where the copy of the second one still was.
  it('the one that was met under another name after the switch is known when it is back under its first one', async () => {
    const files = await given();
    files.throwAway('id:1');
    files.put('id:2', BIG, 'a smaller one');
    await files.pass();
    await files.pass(AFTER_THE_SWITCH);
    files.put('id:1', 'Work/big of May.zip', 'far too large');
    await files.pass(AFTER_THE_SWITCH);
    files.throwAway('id:2');
    files.move('id:1', BIG);
    for (let n = 0; n < 2; n += 1) expect(await files.pass()).toMatchObject({ updated: 0, leftBehind: 1 });
    expect(files.holds.get(BIG)).toBe('a smaller one');
  });

  // Each of these said that everything was copied, and the pass counted one that was left behind.
  it.each([
    ['the other one was copied, and is gone', false, {}, (files: Files) => files.throwAway('id:2')],
    ['the other one was refused, and is gone', true, {}, (files: Files) => files.throwAway('id:2')],
    ['after the switch the other one went to another name', false, AFTER_THE_SWITCH, (files: Files) => files.move('id:2', 'Work/the other.zip')],
  ] as const)('it is named again once it is back: %s', async (_what, refused, more, leaves) => {
    const files = await given();
    files.throwAway('id:1');
    files.put('id:2', BIG, 'a smaller one');
    if (refused) files.refuses.add(BIG);
    await files.pass();
    files.refuses.clear();
    expect(await named(files)).toEqual([]);
    await files.pass(more);
    leaves(files);
    files.put('id:1', BIG, 'far too large');
    for (let n = 0; n < 2; n += 1) expect(await files.pass(more)).toMatchObject({ created: 0, leftBehind: 1 });
    expect(await named(files)).toEqual(['big.zip']);
    expect(await files.ledger.countLeftBehindByDomain(TENANT, MAPPING)).toEqual({ file: 1 });
    // And no more once it is gone for good, and another one is there, and so on: the lists speak of the one that lies there.
    for (const [goes, comes] of [['id:1', 'id:3'], ['id:3', 'id:1'], ['id:1', 'id:4']] as const) {
      files.throwAway(goes);
      files.put(comes, BIG, comes === 'id:1' ? 'far too large' : 'another small one');
      for (let n = 0; n < 2; n += 1) await files.pass(more);
      expect(await named(files), comes).toEqual(comes === 'id:1' ? ['big.zip'] : []);
    }
  });

  it('one that got another name after the switch is tried under it once the switch is undone, and no list names it once it is copied', async () => {
    const files = await given();
    files.throwAway('id:1');
    files.put('id:2', BIG, 'a smaller one');
    await files.pass();
    await files.pass(AFTER_THE_SWITCH);
    files.put('id:1', 'Work/film.zip', 'far too large');
    await files.pass(AFTER_THE_SWITCH);
    expect(await named(files)).toEqual(['film.zip']);
    await files.passes(2);
    expect([files.holds.get('Work/film.zip'), await named(files)]).toEqual(['far too large', []]);
    // Nor after a second switch: it has its copy.
    for (let n = 0; n < 2; n += 1) await files.pass(AFTER_THE_SWITCH);
    expect(await named(files)).toEqual([]);
    await files.pass();
    // And back under its first name it stays behind, as it was, and is called that again.
    files.throwAway('id:2');
    files.move('id:1', BIG);
    expect(await files.pass()).toMatchObject({ updated: 0, leftBehind: 1 });
    expect([files.holds.get(BIG), await named(files)]).toEqual(['a smaller one', ['big.zip']]);
  });

  it('of two that they chose to do without, each under that name once, the list names the one that lies there', async () => {
    const files = await given();
    files.throwAway('id:1');
    files.put('id:2', BIG, 'too large as well');
    files.refuses.add(BIG);
    await files.pass();
    expect(await migrateWithoutIt(files)).toBe(true);
    for (const [goes, comes] of [['id:2', 'id:1'], ['id:1', 'id:2'], ['id:2', 'id:1']] as const) {
      files.throwAway(goes);
      files.put(comes, BIG, comes === 'id:1' ? 'far too large' : 'too large as well');
      for (let n = 0; n < 2; n += 1) expect(await files.pass(), comes).toMatchObject({ leftBehind: 1, failed: 0 });
      expect([await named(files), await files.ledger.countLeftBehindByDomain(TENANT, MAPPING)], comes).toEqual([['big.zip'], { file: 1 }]);
    }
  });

  it('a row of an early release has no number, so nobody can tell: the name stays closed, and the list says so', async () => {
    const files = await given();
    await files.ledger.recordSourceRef(TENANT, MAPPING, 'file', fileNaturalKeyHash(BIG), null);
    files.throwAway('id:1');
    files.put('id:2', BIG, 'a smaller one');
    for (let n = 0; n < 2; n += 1) expect(await files.pass()).toMatchObject({ created: 0, leftBehind: 1 });
    expect(await named(files)).toEqual(['big.zip']);
  });

  it('after the switch one that was tried again under another name is tried under the next one too', async () => {
    const files = await given();
    // Its owner gave it another name, which is another try, and it failed there.
    files.move('id:1', 'Work/big 2.zip');
    files.refuses.add('Work/big 2.zip');
    await files.pass();
    files.move('id:1', 'Work/big 3.zip');
    expect(await files.pass(AFTER_THE_SWITCH)).toMatchObject({ created: 1, leftBehind: 0 });
    expect([files.holds.get('Work/big 3.zip'), await files.ledger.listFailures(TENANT, MAPPING, 'file')]).toEqual(['far too large', []]);
  });

  it('a file that is moved to that name is copied there, and told as moved', async () => {
    const files = await given();
    files.throwAway('id:1');
    files.put('id:2', 'Draft/big.zip', 'a smaller one');
    await files.pass();
    files.move('id:2', BIG);
    await files.pass();
    expect([files.holds.get(BIG), await files.moved()]).toEqual(['a smaller one', [`Draft/big.zip to ${BIG}`]]);
  });

  it('a change that they did without leaves the copy of before, and the name with it, also where another file has it by now: that is said', async () => {
    const files = withOthers(numberedFiles(provider, DropboxFileSource));
    files.put('id:1', BIG, 'the first text');
    await files.pass();
    files.edit('id:1', 'a longer one');
    files.refuses.add(BIG);
    await files.pass();
    expect(await migrateWithoutIt(files)).toBe(true);
    files.refuses.clear();
    for (const now of ['id:1', 'id:2']) {
      if (now === 'id:2') files.throwAway('id:1');
      files.put(now, BIG, 'a longer one still');
      for (let n = 0; n < 2; n += 1) expect(await files.pass(), now).toMatchObject({ updated: 0, leftBehind: 1 });
      expect([files.holds.get(BIG), await named(files)], now).toEqual(['the first text', ['big.zip']]);
    }
  });
});

describe('a Google document that its owner migrates without, in another format', () => {
  const [PPTX, ODP] = ['Work/Deck.pptx', 'Work/Deck.odp'];
  /** Listed as one format, and known by the name that it has in the other. */
  const isCalled = (files: Files, now: string, other: string): void => {
    files.put('id:deck', now, 'a deck that does not go over as it is');
    files.about.set('id:deck', { formerPaths: [other], sourceIdentity: 'id:deck' });
  };

  it.each(['with nothing', 'with a file of their own'])('comes along after the switch, %s under the name that it had', async (which) => {
    const files = withOthers(numberedFiles('google', DropboxFileSource));
    isCalled(files, PPTX, ODP);
    files.refuses.add(PPTX);
    await files.pass();
    expect(await files.ledger.resolveFailure(TENANT, MAPPING, fileNaturalKeyHash(PPTX), 'accept')).toBe(true);
    files.refuses.clear();
    if (which !== 'with nothing') {
      files.throwAway('id:deck');
      files.put('id:own', PPTX, 'an export of their own');
      await files.pass();
    }
    await files.pass(AFTER_THE_SWITCH);
    isCalled(files, ODP, PPTX);
    expect(await files.pass(AFTER_THE_SWITCH)).toMatchObject({ created: 1, leftBehind: 0 });
    expect(files.holds.get(ODP)).toBe('a deck that does not go over as it is');
  });
});

describe('at a Nextcloud, which gives a file no number', () => {
  it('the name stays closed', async () => {
    const files = await leftBehind(numberedFiles('google', DropboxFileSource, { numbers: false }));
    files.throwAway('id:1');
    files.put('id:2', BIG, 'a smaller one');
    expect(await files.pass()).toMatchObject({ created: 0, leftBehind: 1 });
    expect([files.holds.has(BIG), (await rowOf(files))!.status]).toEqual([false, 'left_behind']);
  });
});
