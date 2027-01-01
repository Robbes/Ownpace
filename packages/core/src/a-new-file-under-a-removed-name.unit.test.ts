// Copyright 2027 The Ownpace authors (Apache-2.0)
/**
 * A NEW FILE UNDER THE NAME OF ONE THAT WAS REMOVED HERE IS A NEW FILE (0058 T26; ADR-0024; the owner, 2027-01-01).
 *
 * Somebody throws *report.pdf* away in their old account, and has its copy removed with *Delete it here too*. Later they make a new
 * *report.pdf* in the same folder. That name was never copied again, whatever file had it, and nobody was told. The rule was for the file that
 * was removed: what its owner had erased must not come back by itself when it is listed again. It says nothing of another one.
 *
 * A file that only comes back from the bin still stays away. Which of the two it is, the number says that Dropbox, OneDrive, Google Drive
 * and Box give each file. A Nextcloud gives us none, and there it is another file where it is not as large.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DropboxFileSource } from '@openmig/connectors';
import { fileNaturalKeyHash } from '@openmig/shared';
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

  it('after the switch too, when only what is new is copied', async () => {
    const after = { sourceIsAuthorityOnExistence: false, stillTheAuthority: async () => false };
    const files = await given();
    files.put('id:1', REPORT, 'the report of May');
    await files.pass(after);
    expect(files.holds.has(REPORT)).toBe(false);
    files.throwAway('id:1');
    files.put('id:2', REPORT, 'the report of June');
    await files.pass(after);
    expect(files.holds.get(REPORT)).toBe('the report of June');
  });

  it('a row of an early release that has the path where the number belongs says nothing of it, and the name stays empty', async () => {
    const files = await given();
    for (const row of files.ledger.rows.values()) if (row.status === 'tombstoned') (row as { sourceRef?: string }).sourceRef = REPORT;
    files.put('id:1', REPORT, 'the report of May');
    await files.passes(2);
    expect(files.holds.has(REPORT)).toBe(false);
  });
});

describe('at a server that gives a file no number, as a Nextcloud', () => {
  const given = () => removed(numberedFiles('google', DropboxFileSource, { numbers: false }));

  it('a new file of that name that is not as large is copied', async () => {
    const files = await given();
    files.put('id:2', REPORT, 'the report of June');
    await files.pass();
    expect([files.holds.get(REPORT), (await rowOf(files)).status]).toEqual(['the report of June', 'copied']);
  });

  it('one that is as large can be the one that was removed, so it stays away', async () => {
    const files = await given();
    files.put('id:1', REPORT, 'the report of May');
    expect(await files.pass()).toMatchObject({ created: 0, reappearedAfterRemoval: 1 });
    expect(files.holds.has(REPORT)).toBe(false);
  });
});
