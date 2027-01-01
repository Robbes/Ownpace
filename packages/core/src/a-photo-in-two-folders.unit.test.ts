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
import { MAPPING, numberedFiles, TENANT, withOthers, type Numbered } from './__testing__/numbered-files.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});
const PROVIDERS: ReadonlyArray<Numbered> = ['dropbox', 'google', 'onedrive'];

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

describe.each(PROVIDERS)('a file that went, and what is told of it meanwhile: %s', (provider) => {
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
      for (const one of first.startsWith('Draft') ? ['Draft/plan.txt', 'Work/plan.txt'] : ['Work/plan.txt', 'Draft/plan.txt']) {
        expect(await files.deleteItHereToo(one), `${one}, beginning with ${first}`).toMatchObject({ ok: true });
        await files.pass();
      }
      expect([...files.holds.keys()].filter((path) => path.endsWith('plan.txt'))).toEqual([]);
    }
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
