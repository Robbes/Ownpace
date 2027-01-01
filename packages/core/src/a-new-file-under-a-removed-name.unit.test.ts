// Copyright 2027 The Ownpace authors (Apache-2.0)
/**
 * A NEW FILE UNDER THE NAME OF ONE THAT WAS REMOVED HERE IS A NEW FILE (0058 T26; ADR-0024; the owner, 2027-01-01).
 *
 * Somebody throws *report.pdf* away in their old account, and has its copy removed with *Delete it here too*. Later they make a new
 * *report.pdf* in the same folder. That name was never copied again, whatever file had it, and nobody was told. The rule was for the file that
 * was removed: what its owner had erased must not come back by itself when it is listed again. It says nothing of another one.
 *
 * The file that was removed still stays away when it comes back from the bin, whatever has had its name since. Which of the two it is, the
 * number says that Dropbox, OneDrive, Google Drive and Box give each file. A Nextcloud gives us none. There a new file cannot be told from
 * the one that was put back and worked on, so the name stays closed, as it always was.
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
const REPORT = 'Work/report.pdf';
type Files = ReturnType<typeof numberedFiles>;
const rowOf = async (files: Files, path = REPORT) => (await files.ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash(path)))!;
/** The row of a file that was removed, once another one has its name. */
const rowOfTheRemoved = async (files: Files, number = 'id:1') => files.ledger.find(TENANT, MAPPING, 'file', removedFileKeyHash(fileNaturalKeyHash(REPORT), number));
const AFTER_THE_SWITCH = { sourceIsAuthorityOnExistence: false, stillTheAuthority: async () => false };

/** An account in which the report was copied and thrown away, and its copy removed on a press. */
async function removed(files: Files): Promise<Files> {
  withOthers(files);
  files.put('id:0', 'Work/other.txt', 'another one');
  files.put('id:1', REPORT, 'the report of May');
  await files.pass();
  files.throwAway('id:1');
  await files.passes(2);
  expect(await files.deleteItHereToo(REPORT)).toMatchObject({ ok: true });
  await files.pass();
  expect([files.holds.has(REPORT), (await rowOf(files)).status]).toEqual([false, 'tombstoned']);
  return files;
}

describe.each(['dropbox', 'google', 'onedrive'] as const satisfies ReadonlyArray<Numbered>)('at a provider that numbers its files: %s', (provider) => {
  const given = () => removed(numberedFiles(provider, DropboxFileSource));

  it.each(['the report of June', 'the report of May'])('a new file of that name is copied, and is told of itself from then on, also where it says the same (%s)', async (text) => {
    const files = await given();
    files.put('id:2', REPORT, text);
    expect(await files.pass()).toMatchObject({ created: 1, reappearedAfterRemoval: 0 });
    expect(files.holds.get(REPORT)).toBe(text);
    expect(await rowOf(files)).toMatchObject({ status: 'copied', sourceRef: 'id:2' });
    // And what was decided about the other one stays on record.
    expect(await rowOfTheRemoved(files)).toMatchObject({ status: 'tombstoned', sourceRef: 'id:1', naturalKey: REPORT, deletionAppliedAt: expect.anything() });
    expect(await files.pass()).toMatchObject({ created: 0, reappearedAfterRemoval: 0 });
    // It moves, and is thrown away, and each time its owner is asked: what they said was of the other one.
    files.move('id:2', 'Archive/report.pdf');
    await files.pass();
    expect([await files.moved(), await files.deleted()]).toEqual([[`${REPORT} to Archive/report.pdf`], []]);
    files.throwAway('id:2');
    await files.passes(2);
    expect(await files.deleted()).toEqual(['Archive/report.pdf', REPORT]);
    expect(await files.deleteItHereToo(REPORT)).toMatchObject({ ok: true });
  });

  it('the one that was removed stays away when it comes back from the bin, also when it is worked on after that', async () => {
    const files = await given();
    files.put('id:1', REPORT, 'the report of May');
    expect(await files.pass()).toMatchObject({ created: 0, reappearedAfterRemoval: 1 });
    files.edit('id:1', 'the report of May, and some more');
    expect(await files.pass()).toMatchObject({ created: 0, reappearedAfterRemoval: 1 });
    expect([files.holds.has(REPORT), (await rowOf(files)).status]).toEqual([false, 'tombstoned']);
  });

  it.each([
    ['is thrown away', (files: Files) => files.throwAway('id:2')],
    ['went to another folder', (files: Files) => files.move('id:2', 'Archive/report.pdf')],
  ])('it stays away too when it comes back after the new file of that name %s, and is not taken for that one', async (_what, leaves) => {
    const files = await given();
    files.put('id:2', REPORT, 'the report of June');
    await files.pass();
    leaves(files);
    files.put('id:1', REPORT, 'the report of May');
    expect(await files.pass()).toMatchObject({ reappearedAfterRemoval: 1, updated: 0 });
    await files.pass();
    expect(files.holds.get(REPORT)).toBe('the report of June');
    // The new file is not there any more under that name, and that is told of it.
    const [moved, deleted] = [await files.moved(), await files.deleted()];
    expect([...moved, ...deleted]).toEqual([files.holds.has('Archive/report.pdf') ? `${REPORT} to Archive/report.pdf` : REPORT]);
  });

  it('also where a pass has no time for it, and the old copy of the new file holds the same', async () => {
    const files = await given();
    files.put('id:2', REPORT, 'the report of May');
    await files.pass();
    files.move('id:2', 'Archive/report.pdf');
    await files.pass();
    files.put('id:1', REPORT, 'the report of May');
    await files.passCutOffIn('Work');
    expect((await rowOf(files)).sourceRef, 'the row is of the new file still').toBe('id:2');
    expect(await files.pass()).toMatchObject({ reappearedAfterRemoval: 1 });
    expect([await files.moved(), await files.deleted()]).toEqual([[`${REPORT} to Archive/report.pdf`], []]);
  });

  it('and when the new file of that name had no copy yet: at the limit of a trial, or refused', async () => {
    const files = await given();
    files.put('id:2', REPORT, 'the report of June');
    expect(await files.pass({ firstCopyAllowed: () => false })).toMatchObject({ created: 0, heldAtCeiling: 1 });
    files.throwAway('id:2');
    files.put('id:1', REPORT, 'the report of May');
    expect(await files.pass()).toMatchObject({ created: 0, reappearedAfterRemoval: 1 });
    files.throwAway('id:1');
    files.put('id:3', REPORT, 'the report of July');
    files.refuses.add(REPORT);
    await files.pass();
    files.throwAway('id:3');
    files.refuses.clear();
    files.put('id:1', REPORT, 'the report of May');
    expect(await files.pass()).toMatchObject({ created: 0, reappearedAfterRemoval: 1 });
    expect(files.holds.has(REPORT)).toBe(false);
  });

  it('and each of two that were removed under that name, one after the other', async () => {
    const files = await given();
    files.put('id:2', REPORT, 'the report of June');
    await files.pass();
    files.throwAway('id:2');
    await files.passes(2);
    expect(await files.deleteItHereToo(REPORT)).toMatchObject({ ok: true });
    for (const [number, text] of [['id:1', 'the report of May'], ['id:2', 'the report of June']] as const) {
      files.put(number, REPORT, text);
      expect(await files.pass(), number).toMatchObject({ created: 0, reappearedAfterRemoval: 1 });
      files.throwAway(number);
      await files.pass();
    }
    files.put('id:3', REPORT, 'the report of July');
    await files.pass();
    expect(files.holds.get(REPORT)).toBe('the report of July');
  });

  it('a new file that the new account does not take at first is tried again, and is copied', async () => {
    const files = await given();
    files.put('id:2', REPORT, 'the report of June');
    files.refuses.add(REPORT);
    await files.passes(2);
    expect(await rowOf(files)).toMatchObject({ status: 'failed', targetId: '' });
    files.refuses.clear();
    await files.pass();
    expect([files.holds.get(REPORT), (await rowOf(files)).status]).toEqual(['the report of June', 'copied']);
  });

  it('and so it is where the pass that lists it first has no time for it, also when it says the same', async () => {
    const files = await given();
    files.put('id:2', REPORT, 'the report of May');
    await files.passCutOffIn('Work');
    expect((await rowOf(files)).sourceRef, 'the row is of the other one still').toBe('id:1');
    await files.pass();
    expect([files.holds.get(REPORT), (await rowOf(files)).sourceRef]).toEqual(['the report of May', 'id:2']);
  });

  it('where its owner has a file of their own under that name by now, that one stays as it is', async () => {
    const files = await given();
    files.holds.set(REPORT, 'a report of their own');
    files.put('id:2', REPORT, 'the report of June');
    await files.passes(2);
    expect([files.holds.get(REPORT), (await rowOf(files)).status]).toEqual(['a report of their own', 'adopted']);
  });

  it('a file that is moved to that name is copied there, and told as moved', async () => {
    const files = await given();
    files.put('id:2', 'Draft/report.pdf', 'the report of June');
    await files.pass();
    files.move('id:2', REPORT);
    await files.pass();
    expect([files.holds.get(REPORT), await files.moved()]).toEqual(['the report of June', [`Draft/report.pdf to ${REPORT}`]]);
  });

  describe('after the switch, when only what is new is copied', () => {
    it('a new file of that name is, and the one that was removed is not, under that name or another', async () => {
      const files = await given();
      files.put('id:1', REPORT, 'the report of May');
      await files.pass(AFTER_THE_SWITCH);
      expect(files.holds.has(REPORT)).toBe(false);
      files.throwAway('id:1');
      files.put('id:2', REPORT, 'the report of June');
      await files.pass(AFTER_THE_SWITCH);
      expect(files.holds.get(REPORT)).toBe('the report of June');
      files.put('id:1', 'Work/report of May.pdf', 'the report of May');
      expect(await files.pass(AFTER_THE_SWITCH)).toMatchObject({ created: 0, reappearedAfterRemoval: 1 });
      expect(files.holds.has('Work/report of May.pdf')).toBe(false);
    });

    it('a file that only goes to that name is not copied once more', async () => {
      const files = await given();
      files.put('id:2', 'Draft/report.pdf', 'the report of June');
      await files.pass();
      files.move('id:2', REPORT);
      expect(await files.pass(AFTER_THE_SWITCH)).toMatchObject({ created: 0 });
      expect([files.holds.has(REPORT), files.holds.get('Draft/report.pdf')]).toEqual([false, 'the report of June']);
      expect(await rowOf(files)).toMatchObject({ status: 'copied', sourceRef: 'id:2', targetId: 'Draft/report.pdf' });
    });
  });

  it.each([['the path where the number belongs', REPORT], ['no number', undefined]])('a row of an early release that has %s says nothing of it, and the name stays closed', async (_what, ref) => {
    const files = await given();
    for (const row of files.ledger.rows.values()) if (row.status === 'tombstoned') (row as { sourceRef?: string | undefined }).sourceRef = ref;
    files.put('id:2', REPORT, 'the report of June');
    await files.passes(2);
    expect([files.holds.has(REPORT), (await rowOf(files)).sourceRef], 'nor does it get the number of whoever lies there').toEqual([false, ref]);
    files.throwAway('id:2');
    files.put('id:1', REPORT, 'the report of May');
    await files.passes(2);
    expect(files.holds.has(REPORT)).toBe(false);
  });
});

/** Many people move a file so: a copy somewhere else, and the first one thrown away. Google names it in its bin, so it stands on *Moved* and on *Deleted*, and either press removes it. */
it('thrown away after it was copied elsewhere, and removed with *Delete it here too*: it stays away when it is back, and another file comes', async () => {
  const files = withOthers(numberedFiles('google', DropboxFileSource));
  files.put('id:1', REPORT, 'the report of May');
  await files.pass();
  files.put('id:2', 'Archive/report.pdf', 'the report of May');
  files.throwAway('id:1');
  await files.passes(2);
  expect([await files.moved(), await files.deleted()]).toEqual([[`${REPORT} to Archive/report.pdf`], [REPORT]]);
  expect(await files.deleteItHereToo(REPORT)).toMatchObject({ ok: true });
  files.put('id:1', REPORT, 'the report of May');
  await files.passes(2);
  expect(files.holds.has(REPORT)).toBe(false);
  files.throwAway('id:1');
  files.put('id:3', REPORT, 'the report of June');
  await files.pass();
  expect(files.holds.get(REPORT)).toBe('the report of June');
  // And by *Remove the old copy* nothing was said of the file, only of its old place.
  files.move('id:3', 'Archive/report of June.pdf');
  await files.passes(2);
  expect(await files.removeTheOldCopyOf(REPORT)).toMatchObject({ ok: true });
  files.move('id:3', REPORT);
  await files.pass();
  expect(files.holds.get(REPORT)).toBe('the report of June');
});

/** Google Drive can hold two files of one name in a folder, and the reader gives the plain name to the oldest (`google-drive-source.ts`). */
it('put back beside the new one, where the old account holds two of one name: the one that was removed stays away, and the new one is there once', async () => {
  const files = await removed(numberedFiles('google', DropboxFileSource));
  files.put('id:2', REPORT, 'the report of June');
  await files.pass();
  files.move('id:2', 'Work/report (2).pdf');
  files.put('id:1', REPORT, 'the report of May');
  await files.passes(2);
  expect([files.holds.get(REPORT), files.holds.get('Work/report (2).pdf')]).toEqual(['the report of June', 'the report of June']);
  expect([await files.moved(), await files.deleted()]).toEqual([[`${REPORT} to Work/report (2).pdf`], []]);
  expect(await files.removeTheOldCopyOf(REPORT)).toMatchObject({ ok: true });
  await files.passes(2);
  expect([files.holds.has(REPORT), files.holds.get('Work/report (2).pdf')]).toEqual([false, 'the report of June']);
});

it('at a server that gives a file no number, as a Nextcloud, the name stays closed: what is put back there can have been worked on', async () => {
  const files = await removed(numberedFiles('google', DropboxFileSource, { numbers: false }));
  files.put('id:1', REPORT, 'the report of May');
  expect(await files.pass()).toMatchObject({ created: 0, reappearedAfterRemoval: 1 });
  files.edit('id:1', 'the report of May, and some more');
  expect(await files.pass()).toMatchObject({ created: 0, reappearedAfterRemoval: 1 });
  expect([files.holds.has(REPORT), (await rowOf(files)).status]).toEqual([false, 'tombstoned']);
});
