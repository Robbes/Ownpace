// Copyright 2027 The Ownpace authors (Apache-2.0)
/**
 * WHAT LIES IN THE BIN UNDER A NAME CAN BE AN EARLIER FILE OF THAT NAME (0058 T27, 2027-01-02).
 *
 * A Nextcloud keeps what was thrown away under the name that it had. Many programs save a file by throwing the old one away and making a new
 * one, and people do so too. Then the bin holds *agenda.docx* while *agenda.docx* is there. When that one only moved to another folder, its
 * old name was gone and the bin had it. So it was told as thrown away, with a press that removes its copy. Where its new place had refused
 * it, that was the only copy.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DropboxFileSource } from '@openmig/connectors';
import { MAPPING, numberedFiles, TENANT, withOthers } from './__testing__/numbered-files.ts';

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});
const AGENDA = 'Work/agenda.docx';
const THERE = 'Archive/agenda.docx';

/** A Nextcloud with an agenda that was saved anew, so that the one before it lies in the bin under its name. */
async function savedAnew({ beforeTheFirstPass = false } = {}) {
  const files = withOthers(numberedFiles('google', DropboxFileSource, { numbers: false }));
  files.put('id:0', 'Work/other.txt', 'another one');
  files.put('id:1', AGENDA, 'the agenda of May');
  if (!beforeTheFirstPass) await files.pass();
  files.throwAway('id:1');
  files.put('id:2', AGENDA, 'the agenda of June');
  await files.pass();
  expect([files.holds.get(AGENDA), await files.deleted()]).toEqual(['the agenda of June', []]);
  return files;
}

describe.each([
  ['that was saved anew after its first copy', false],
  ['that was saved anew before the migration began', true],
])('a file %s, and lies in the bin in its earlier form', (_what, beforeTheFirstPass) => {
  it('is told as moved when it moves, and not as thrown away', async () => {
    const files = await savedAnew({ beforeTheFirstPass });
    files.move('id:2', THERE);
    await files.passes(3);
    expect([await files.moved(), await files.deleted()]).toEqual([[`${AGENDA} to ${THERE}`], []]);
  });

  it('and where its new place refuses it, its only copy is not offered for removal', async () => {
    const files = await savedAnew({ beforeTheFirstPass });
    files.move('id:2', THERE);
    files.refuses.add(THERE);
    await files.passes(3);
    // Missed, and told as that: an assumption, which offers nothing.
    expect(await files.evidenceOf(AGENDA)).toBe('inferred');
    expect(await files.deleteItHereToo(AGENDA)).toMatchObject({ ok: false });
    expect(files.holds.get(AGENDA)).toBe('the agenda of June');
  });

  it('nor after *Try again*, when all is read from the beginning', async () => {
    const files = await savedAnew({ beforeTheFirstPass });
    files.move('id:2', THERE);
    files.refuses.add(THERE);
    await files.pass();
    await files.cursors.startOver(TENANT, MAPPING);
    await files.passes(2);
    expect(await files.evidenceOf(AGENDA)).toBe('inferred');
  });

  it('and is told as thrown away when it is, for then it lies there itself', async () => {
    const files = await savedAnew({ beforeTheFirstPass });
    files.throwAway('id:2');
    await files.pass();
    expect([await files.deleted(), await files.evidenceOf(AGENDA)]).toEqual([[AGENDA], 'trashed']);
    expect(await files.deleteItHereToo(AGENDA)).toMatchObject({ ok: true });
  });
});

it('a file that is thrown away, put back, and thrown away once more is told each time', async () => {
  const files = withOthers(numberedFiles('google', DropboxFileSource, { numbers: false }));
  files.put('id:1', AGENDA, 'the agenda of May');
  await files.pass();
  for (const evidence of ['trashed', undefined, 'trashed'] as const) {
    if (evidence === undefined) files.put('id:1', AGENDA, 'the agenda of May');
    else files.throwAway('id:1');
    await files.pass();
    expect(await files.evidenceOf(AGENDA)).toBe(evidence);
  }
});
