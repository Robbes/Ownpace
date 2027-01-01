// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE PHOTO IN TWO FOLDERS, AND WHAT BECOMES OF THE TWO (0058 T25, 2027-01-01).
 *
 * Dropbox, OneDrive and Google Drive give each file a number that it keeps, and by that number we know it under another name. But the number
 * stands on the row of a copy, and another file can have taken that place meanwhile. It holds the same, so nothing was written, and the row
 * kept the number of the one that went. Then the old copies were told nowhere, or with the wrong place, and now and then the only copy
 * of a file that was still there was offered for removal. A reading found these weeks. Over the real pass, and at Dropbox the real reader.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileNaturalKeyHash } from '@openmig/shared';
import { DropboxFileSource } from '@openmig/connectors';
import { MAPPING, numberedFiles as filesOf, TENANT, withOthers, type Numbered } from './__testing__/numbered-files.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});
const PROVIDERS: ReadonlyArray<Numbered> = ['dropbox', 'google', 'onedrive'];

const numberedFiles = (kind: Numbered) => filesOf(kind, DropboxFileSource);

/** Each old copy that is offered, removed by whoever presses all there is. */
async function pressAll(files: ReturnType<typeof numberedFiles>): Promise<void> {
  for (const one of await files.moved()) await files.removeTheOldCopyOf(one.slice(0, one.indexOf(' to ')));
  for (const one of await files.deleted()) await files.deleteItHereToo(one);
}

describe.each(PROVIDERS)('at a provider that numbers its files: %s', (provider) => {
  /** The photo went from *Camera* to *Album*, and a copy of it was put back in *Camera*. */
  const movedAndCopiedBack = async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'Camera/x.jpg', 'the photo');
    await files.pass();
    files.move('id:1', 'Album/x.jpg');
    await files.pass();
    files.put('id:2', 'Camera/x.jpg', 'the photo');
    await files.pass();
    expect([await files.moved(), await files.deleted()]).toEqual([[], []]);
    return files;
  };

  it('the one folder is thrown away, and the other one gets its name: each old copy is told with its new place, and can go', async () => {
    const files = withOthers(numberedFiles(provider));
    for (const n of [1, 2]) for (const at of ['Photos', 'Photos (1)']) files.put(`id:${at} ${n}`, `${at}/${n}.jpg`, `photo ${n}`);
    await files.pass();
    for (const n of [1, 2]) files.throwAway(`id:Photos ${n}`);
    for (const n of [1, 2]) files.move(`id:Photos (1) ${n}`, `Photos/${n}.jpg`);
    for (let n = 0; n < 3; n += 1) {
      await files.pass();
      expect([await files.moved(), await files.deleted()]).toEqual([['Photos (1)/1.jpg to Photos/1.jpg', 'Photos (1)/2.jpg to Photos/2.jpg'], []]);
    }
    await pressAll(files);
    expect([...files.holds.keys()].filter((path) => path.startsWith('Photos')).sort()).toEqual(['Photos/1.jpg', 'Photos/2.jpg']);
  });

  it('the copy that was put back goes on to a third folder: it is told as moved there', async () => {
    const files = await movedAndCopiedBack();
    files.move('id:2', 'Holiday/x.jpg');
    await files.passes(3);
    expect([await files.moved(), await files.deleted()]).toEqual([['Camera/x.jpg to Holiday/x.jpg'], []]);
  });

  it('and where its next place takes nothing its old copy stays, for the other one is no copy of it, with somebody looking or nobody', async () => {
    const files = await movedAndCopiedBack();
    files.move('id:2', 'Holiday/x.jpg');
    files.refuses.add('Holiday/x.jpg');
    await files.passes(3);
    await files.unattended();
    await pressAll(files);
    expect([...files.holds.keys()].filter((path) => path.endsWith('x.jpg')).sort()).toEqual(['Album/x.jpg', 'Camera/x.jpg']);
  });

  it('the other one is edited and thrown away: that one is told as deleted, and not as moved to the first', async () => {
    const files = await movedAndCopiedBack();
    files.edit('id:1', 'the photo, cut to size');
    await files.pass();
    files.throwAway('id:1');
    await files.passes(3);
    expect([await files.moved(), await files.deleted()]).toEqual([[], ['Album/x.jpg']]);
  });

  it('a file that is thrown away and uploaded again keeps its copy, when its next name is taken in the new account', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'report.pdf', 'words');
    await files.pass();
    files.throwAway('id:1');
    files.put('id:2', 'report.pdf', 'words');
    await files.pass();
    files.holds.set('summary.pdf', 'something of their own');
    files.move('id:2', 'summary.pdf');
    await files.passes(3);
    await pressAll(files);
    expect(files.holds.get('report.pdf')).toBe('words');
  });

  it('a file whose next name takes nothing keeps its only copy, also when a copy of it was put back in its place and thrown away', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'plan.txt', 'the plan');
    await files.pass();
    files.move('id:1', 'no/plan.txt');
    files.refuses.add('no/plan.txt');
    files.put('id:2', 'plan.txt', 'the plan');
    await files.pass();
    files.throwAway('id:2');
    await files.passes(3);
    await pressAll(files);
    expect(files.holds.get('plan.txt')).toBe('the plan');
    // And once it has one under its next name, the old one is that of the copy that went.
    files.refuses.clear();
    await files.passes(2);
    expect([await files.moved(), await files.deleted()]).toEqual([['plan.txt to no/plan.txt'], []]);
  });

  it('a photo that was copied back keeps its only copy, also where the pass that lists it there has no time for it', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'Camera/x.jpg', 'the photo');
    await files.pass();
    files.move('id:1', 'Album/x.jpg');
    await files.pass();
    files.put('id:2', 'Camera/x.jpg', 'the photo');
    files.edit('id:1', 'the photo, cut to size');
    await files.passCutOffIn('Camera');
    files.move('id:2', 'Holiday/x.jpg');
    files.refuses.add('Holiday/x.jpg');
    await files.passes(3);
    await pressAll(files);
    expect([...files.holds.values()]).toContain('the photo');
  });

  it('a place whose next file could not be written is that of the file before it, and its only copy stays', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'offer.pdf', 'the offer of May');
    await files.pass();
    files.refuses.add('offer.pdf').add('old/offer.pdf');
    files.move('id:1', 'old/offer.pdf');
    files.put('id:2', 'offer.pdf', 'the offer of June');
    await files.pass();
    files.refuses.delete('offer.pdf');
    files.move('id:2', 'sent/offer.pdf');
    await files.passes(3);
    await pressAll(files);
    expect([files.holds.get('offer.pdf'), files.holds.get('sent/offer.pdf')]).toEqual(['the offer of May', 'the offer of June']);
  });
});

describe.each(PROVIDERS)('another file has the name of one that was copied, and holds the same: %s', (provider) => {
  /** The plan was copied from *Draft*, went on to another place, and a copy of it was put back. That one is thrown away after some passes. */
  const andThatOneGoes = async (files: ReturnType<typeof numberedFiles>, to: string, before?: () => Promise<unknown>) => {
    files.move('id:1', to);
    files.put('id:2', 'Draft/plan.txt', 'the plan');
    await before?.();
    await files.passes(2);
    files.throwAway('id:2');
    await files.passes(3);
    await pressAll(files);
  };

  it('the first one went into a folder that cannot be read: its only copy stays', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:0', 'Shared/there.txt', 'there');
    files.put('id:1', 'Draft/plan.txt', 'the plan');
    await files.pass();
    files.closed.add('Shared');
    await andThatOneGoes(files, 'Shared/plan.txt');
    expect(files.holds.get('Draft/plan.txt')).toBe('the plan');
    // And it is told as the first one's, once that folder can be read.
    files.closed.clear();
    await files.passes(2);
    expect([await files.moved(), await files.deleted()]).toEqual([['Draft/plan.txt to Shared/plan.txt'], []]);
  });

  it('the first one went to where its owner has a file of their own in the new account: its only copy stays', async () => {
    const files = withOthers(numberedFiles(provider));
    files.holds.set('Work/plan.txt', 'a plan of their own');
    files.put('id:1', 'Draft/plan.txt', 'the plan');
    await files.pass();
    await andThatOneGoes(files, 'Work/plan.txt');
    expect(Object.fromEntries([...files.holds].filter(([path]) => path.endsWith('plan.txt')))).toEqual({ 'Draft/plan.txt': 'the plan', 'Work/plan.txt': 'a plan of their own' });
  });

  it('the first one went back to where its copy is an older one, and no pass had time for it there: the copy with its last words stays', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'Work/plan.txt', 'first words');
    await files.pass();
    files.move('id:1', 'Draft/plan.txt');
    files.edit('id:1', 'the plan');
    await files.pass();
    files.refuses.add('Work/plan.txt');
    await andThatOneGoes(files, 'Work/plan.txt', () => files.passCutOffIn('Work'));
    expect(files.holds.get('Draft/plan.txt')).toBe('the plan');
  });
});

describe.each(PROVIDERS)('whose copy it is, where another file has its name: %s', (provider) => {
  it('one that holds something else, and that no pass had time for: the copy is told as moved to where its own file is', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'Inbox/offer.pdf', 'the offer of May');
    await files.pass();
    files.move('id:1', 'Archive/offer.pdf');
    await files.pass();
    files.put('id:2', 'Inbox/offer.pdf', 'the offer of June');
    await files.passCutOffIn('Inbox');
    files.move('id:2', 'Sent/offer.pdf');
    files.refuses.add('Sent/offer.pdf');
    await files.passes(2);
    expect([await files.moved(), await files.deleted()]).toEqual([['Inbox/offer.pdf to Archive/offer.pdf'], []]);
  });

  it('one in a place where its owner has a file of their own: what becomes of that one says nothing of the first', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:0', 'Shared/there.txt', 'there');
    files.holds.set('Draft/plan.txt', 'a plan of their own');
    files.put('id:1', 'Draft/plan.txt', 'the plan');
    await files.pass();
    files.move('id:1', 'Work/plan.txt');
    files.put('id:2', 'Draft/plan.txt', 'another plan');
    await files.pass();
    files.throwAway('id:2');
    files.move('id:1', 'Shared/plan.txt');
    files.closed.add('Shared');
    await files.passes(3);
    await pressAll(files);
    expect(files.holds.get('Work/plan.txt')).toBe('the plan');
  });

  it('a copy that was removed on a press: its row keeps the number of what it was of', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'Draft/plan.txt', 'words');
    await files.pass();
    files.throwAway('id:1');
    await files.passes(2);
    expect(await files.deleteItHereToo('Draft/plan.txt')).toMatchObject({ ok: true });
    files.put('id:2', 'Draft/plan.txt', 'words');
    await files.passes(2);
    expect((await files.ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash('Draft/plan.txt')))!.sourceRef).toBe('id:1');
  });

  it('a row of which nobody wrote down the number gets that of the file at its name', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'Draft/plan.txt', 'first words');
    await files.pass();
    for (const row of files.ledger.rows.values()) delete (row as { sourceRef?: string }).sourceRef;
    await files.pass();
    files.move('id:1', 'Work/plan.txt');
    files.edit('id:1', 'other words');
    await files.pass();
    expect([await files.moved(), await files.deleted()]).toEqual([['Draft/plan.txt to Work/plan.txt'], []]);
  });
});

describe.each(PROVIDERS)('a file that went, and what is told of it meanwhile: %s', (provider) => {
  it('it went on into a folder that cannot be read: its first copy stays told as moved, and its second one is missed', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:0', 'Shared/there.txt', 'there');
    files.put('id:1', 'Draft/plan.txt', 'first words');
    await files.pass();
    files.move('id:1', 'Work/plan.txt');
    files.edit('id:1', 'other words');
    await files.pass();
    files.move('id:1', 'Shared/plan.txt');
    files.closed.add('Shared');
    await files.passes(3);
    expect([await files.moved(), await files.deleted()]).toEqual([['Draft/plan.txt to Work/plan.txt'], ['Work/plan.txt']]);
  });

  it('its owner said to keep the old copy, and threw the file away later: they are asked about the new one alone', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'Draft/plan.txt', 'first words');
    await files.pass();
    files.move('id:1', 'Work/plan.txt');
    files.edit('id:1', 'other words');
    await files.pass();
    await files.ledger.resolveMove(TENANT, MAPPING, fileNaturalKeyHash('Draft/plan.txt'), 'keep');
    files.throwAway('id:1');
    await files.passes(3);
    expect([await files.moved(), await files.deleted()]).toEqual([[], ['Work/plan.txt']]);
  });

  it('it was thrown away, and a copy of it has its new name: the old copy is told as moved there, and can go', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'Draft/plan.txt', 'words');
    await files.pass();
    files.move('id:1', 'Work/plan.txt');
    await files.pass();
    files.throwAway('id:1');
    files.put('id:2', 'Work/plan.txt', 'words');
    await files.passes(3);
    expect([await files.moved(), await files.deleted()]).toEqual([['Draft/plan.txt to Work/plan.txt'], []]);
    expect(await files.removeTheOldCopyOf('Draft/plan.txt')).toMatchObject({ ok: true });
  });

  it('passes that stop before they come to its new folder do not count it as missed', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:0', 'Work/there.txt', 'there');
    files.put('id:3', 'Draft/stays.txt', 'stays');
    files.put('id:4', 'Meetings/notes.txt', 'notes');
    files.put('id:1', 'Draft/plan.txt', 'words');
    await files.pass();
    files.move('id:1', 'Work/plan.txt');
    for (let n = 0; n < 3; n += 1) await files.passCutOffIn('Meetings');
    expect([await files.deleted(), (await files.ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash('Draft/plan.txt')))!.absentPasses ?? 0]).toEqual([[], 0]);
  });

  it('it was worked on there and put back: the copy with that work is not offered while the one in its first place is an older one', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'Draft/plan.txt', 'first words');
    await files.pass();
    files.move('id:1', 'Work/plan.txt');
    files.edit('id:1', 'first words, and a week of work');
    await files.pass();
    files.move('id:1', 'Draft/plan.txt');
    // Its time is up before it comes to this file. And the next time the new account does not take it.
    await files.passCutOffIn('Draft');
    expect(await files.moved()).toEqual([]);
    files.refuses.add('Draft/plan.txt');
    await files.pass();
    expect([await files.moved(), files.holds.get('Work/plan.txt')]).toEqual([[], 'first words, and a week of work']);
    files.refuses.clear();
    await files.pass();
    expect([await files.moved(), files.holds.get('Draft/plan.txt')]).toEqual([['Work/plan.txt to Draft/plan.txt'], 'first words, and a week of work']);
  });

  it('it changed there and was thrown away: both copies are told as deleted, and none as moved to where nothing is', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'Draft/plan.txt', 'first words');
    await files.pass();
    files.move('id:1', 'Work/plan.txt');
    files.edit('id:1', 'other words');
    await files.pass();
    expect(await files.moved()).toEqual(['Draft/plan.txt to Work/plan.txt']);
    files.throwAway('id:1');
    await files.passes(3);
    expect([await files.moved(), await files.deleted()]).toEqual([[], ['Draft/plan.txt', 'Work/plan.txt']]);
  });

  it('its folder got another name, and two passes have no time for what is in it: nothing is told as deleted', async () => {
    const files = withOthers(numberedFiles(provider));
    for (const n of [1, 2, 3]) files.put(`id:${n}`, `old name/${n}.jpg`, `photo ${n}`);
    await files.pass();
    for (const n of [1, 2, 3]) files.move(`id:${n}`, `the new name/${n}.jpg`);
    for (let n = 0; n < 2; n += 1) await files.passCutOffIn('the new name');
    expect(await files.deleted()).toEqual([]);
    await files.pass();
    expect([await files.moved(), await files.deleted()]).toEqual([[1, 2, 3].map((n) => `old name/${n}.jpg to the new name/${n}.jpg`), []]);
  });

  it('it is in a folder that cannot be read: it is missed, as far as anybody can tell, but its copy cannot go, and it is told as moved once that one can be read', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:0', 'Shared/there.txt', 'there');
    files.put('id:1', 'report.pdf', 'words');
    await files.pass();
    files.move('id:1', 'Shared/report.pdf');
    files.closed.add('Shared');
    await files.passes(3);
    expect(await files.moved()).toEqual([]);
    await pressAll(files);
    expect(files.holds.get('report.pdf')).toBe('words');
    files.closed.clear();
    await files.pass();
    expect([await files.moved(), await files.deleted()]).toEqual([['report.pdf to Shared/report.pdf'], []]);
  });

  it('it was thrown away after it had moved: both copies can go, whichever of them is pressed first', async () => {
    for (const first of ['Draft/plan.txt', 'Work/plan.txt']) {
      const files = withOthers(numberedFiles(provider));
      files.put('id:1', 'Draft/plan.txt', 'words');
      await files.pass();
      files.move('id:1', 'Work/plan.txt');
      await files.pass();
      files.throwAway('id:1');
      await files.passes(2);
      expect([await files.moved(), await files.deleted()], first).toEqual([[], ['Draft/plan.txt', 'Work/plan.txt']]);
      // In the old account's own words: OneDrive reports it, and the others have a bin.
      const said = provider === 'onedrive' ? 'reported' : 'trashed';
      expect([await files.evidenceOf('Draft/plan.txt'), await files.evidenceOf('Work/plan.txt')], first).toEqual([said, said]);
      for (const one of first.startsWith('Draft') ? ['Draft/plan.txt', 'Work/plan.txt'] : ['Work/plan.txt', 'Draft/plan.txt']) {
        expect(await files.deleteItHereToo(one), `${one}, beginning with ${first}`).toMatchObject({ ok: true });
        await files.pass();
      }
      expect([...files.holds.keys()].filter((path) => path.endsWith('plan.txt'))).toEqual([]);
    }
  });

  it('and put back after the one copy was removed: the other one is not offered any more, for it is the only one', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:1', 'Draft/plan.txt', 'words');
    await files.pass();
    files.move('id:1', 'Work/plan.txt');
    await files.pass();
    files.throwAway('id:1');
    // At once, before the old one was missed even once: that a file is back ends a count, and the word itself has to go as well.
    for (let n = 0; n < 2 && !(await files.deleted()).includes('Work/plan.txt'); n += 1) await files.pass();
    expect(await files.deleteItHereToo('Work/plan.txt')).toMatchObject({ ok: true });
    files.put('id:1', 'Work/plan.txt', 'words');
    await files.passes(2);
    expect(await files.deleted()).toEqual([]);
    await pressAll(files);
    expect(files.holds.get('Draft/plan.txt')).toBe('words');
  });

  it('and when it goes on from there into a folder that cannot be read, what was said of it long ago counts for nothing', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:0', 'Shared/there.txt', 'there');
    files.put('id:1', 'Draft/plan.txt', 'words');
    await files.pass();
    files.move('id:1', 'Work/plan.txt');
    await files.pass();
    files.throwAway('id:1');
    await files.passes(2);
    expect(await files.deleteItHereToo('Draft/plan.txt')).toMatchObject({ ok: true });
    files.put('id:1', 'Work/plan.txt', 'words');
    await files.passes(2);
    files.move('id:1', 'Shared/plan.txt');
    files.closed.add('Shared');
    await files.passes(3);
    await pressAll(files);
    expect(files.holds.get('Work/plan.txt')).toBe('words');
  });

  it('its owner said to keep a copy that was only missed, and threw the file away later: nobody asks about that copy again', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:0', 'Shared/there.txt', 'there');
    files.put('id:1', 'Draft/plan.txt', 'words');
    await files.pass();
    files.move('id:1', 'Shared/plan.txt');
    files.closed.add('Shared');
    await files.passes(2);
    expect(await files.deleted()).toEqual(['Draft/plan.txt']);
    await files.ledger.resolveDeletion(TENANT, MAPPING, fileNaturalKeyHash('Draft/plan.txt'), 'keep');
    files.closed.clear();
    await files.pass();
    files.throwAway('id:1');
    const told = [];
    for (let n = 0; n < 3; n += 1) told.push(...((await files.pass()).deletions ?? []).map(({ naturalKeyHash }) => naturalKeyHash));
    expect([...new Set(told)]).toEqual([fileNaturalKeyHash('Shared/plan.txt')]);
  });

  it('it moved while the pass ran, into a folder that was listed by then: its only copy cannot go, and the next pass tells where it is', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:0', 'Archive/there.txt', 'there');
    files.put('id:1', 'Work/plan.txt', 'the plan');
    files.put('id:2', 'Work/other.txt', 'something else');
    await files.pass();
    files.meanwhile.set('Archive', () => files.move('id:1', 'Archive/plan.txt'));
    await files.pass();
    expect([files.meanwhile.size, await files.moved(), await files.deleted()]).toEqual([0, [], []]);
    await pressAll(files);
    expect(files.holds.get('Work/plan.txt')).toBe('the plan');
    await files.pass();
    expect([await files.moved(), await files.deleted()]).toEqual([['Work/plan.txt to Archive/plan.txt'], []]);
  });

  it('and one folder that refuses on every pass keeps nothing else from being told as gone', async () => {
    const files = withOthers(numberedFiles(provider));
    files.put('id:0', 'Shared/there.txt', 'there');
    files.put('id:1', 'report.pdf', 'words');
    await files.pass();
    files.closed.add('Shared');
    files.throwAway('id:1');
    await files.passes(3);
    expect(await files.deleted()).toEqual(['report.pdf']);
  });
});

it('where a listing hands over only what changed, a file that moved and changed stays told as moved, and nothing is written about it again', async () => {
  const files = withOthers(numberedFiles('onedrive'));
  files.how.onlyWhatChanged = true;
  files.put('id:1', 'Draft/plan.txt', 'first words');
  await files.pass();
  files.move('id:1', 'Work/plan.txt');
  files.edit('id:1', 'other words');
  await files.passes(2);
  const wrote = (['clearMove', 'recordMove', 'clearAbsent'] as const).map((name) => vi.spyOn(files.ledger, name));
  await files.passes(2);
  expect([await files.moved(), await files.deleted(), wrote.map((spy) => spy.mock.calls.length)]).toEqual([['Draft/plan.txt to Work/plan.txt'], [], [0, 0, 0]]);
});

it('whoever keeps a copy that was told as deleted is not asked again, though its row also said that it had moved', async () => {
  const files = withOthers(numberedFiles('dropbox'));
  files.put('id:1', 'report.pdf', 'words');
  await files.pass();
  files.move('id:1', 'summary.pdf');
  await files.pass();
  // As the release before left it, of a file that was renamed twice: on both lists, with its first new name.
  const key = fileNaturalKeyHash('report.pdf');
  await files.ledger.recordTrashedDeletion(TENANT, MAPPING, 'file', key);
  await files.ledger.resolveDeletion(TENANT, MAPPING, key, 'keep');
  files.move('id:1', 'final.pdf');
  await files.passes(2);
  expect(await files.moved()).toEqual(['report.pdf to final.pdf', 'summary.pdf to final.pdf']);
  files.throwAway('id:1');
  await files.passes(3);
  expect(await files.deleted()).toEqual(['final.pdf', 'summary.pdf']);
});
