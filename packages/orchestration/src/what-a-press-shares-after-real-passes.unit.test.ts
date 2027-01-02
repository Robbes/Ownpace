// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHERE A PRESS SHARES A FILE OR A FOLDER, BY BOOKS THAT PASSES WROTE (workplan
 * 0055 T6). `where-the-copy-of-a-shared-file-is` asks the same of rows that a
 * test wrote. Here the old account is changed as people change one, the passes
 * run over the real tables and the real WebDAV writer, and then it is asked what
 * somebody would be given.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFilesAtTarget } from '@openmig/ledger';
import { clean, down, inDb, migration, newAccount, oldAccount, ONE, OURS, q, TENANT, THEIRS, up } from './__testing__/accounts-with-files.ts';

beforeAll(up, 120_000);
afterAll(down);
beforeEach(async () => {
  vi.restoreAllMocks();
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  await clean();
});

const AFTER = 'after the switch';
/** Where a press shares this, by the books, and by the number that its row on the list has. */
const where = (path: string, number?: string) => {
  const one = { path, ...(number === undefined ? { isContainer: true } : { isContainer: false, number }) };
  return inDb(async (db) => (await readFilesAtTarget(db, TENANT, ONE, [one]))(one));
};

describe('a file whose name went to another one before the switch', () => {
  it('is not that other one, and is found again under the name that it has now', async () => {
    const [from, to] = [oldAccount({ numbers: true }), newAccount()];
    from.put('Agenda.txt', 'for Erik');
    const eriks = from.files.get('Agenda.txt')!.id;
    const one = migration(from, to);
    await one.pass();
    // Erik's row was read here, and says "Agenda.txt".
    expect(to.says((await where('Agenda.txt', eriks))!)).toBe('for Erik');
    from.rename('Agenda.txt', 'Agenda of June.txt');
    await one.pass();
    from.put('Agenda.txt', 'for Ada alone');
    for (let passes = 0; passes < 3; passes += 1) await one.pass();
    expect(await where('Agenda.txt', eriks)).toBeUndefined();
    expect(to.says((await where('Agenda of June.txt', eriks))!)).toBe('for Erik');
    expect(to.says((await where('Agenda.txt', from.files.get('Agenda.txt')!.id))!)).toBe('for Ada alone');
  });
});

describe('a folder that was renamed after the switch', () => {
  it('is nowhere of its own, also once it got a new file, nor is another one that got its old name', async () => {
    const [from, to] = [oldAccount({ numbers: true }), newAccount()];
    for (const n of [1, 2, 3]) from.put(`Choir/song ${n}.txt`, `song ${n}`);
    from.put('Work/plan.txt', 'plan');
    const one = migration(from, to);
    await one.pass();
    expect([await where('Choir'), await where('Work')]).toEqual(['Choir', 'Work']);
    for (const n of [1, 2, 3]) from.rename(`Choir/song ${n}.txt`, `Choir 2026/song ${n}.txt`);
    await one.pass(AFTER);
    from.put('Choir 2026/programme.txt', 'programme');
    from.put('Choir/board only.txt', 'for the board');
    for (let passes = 0; passes < 2; passes += 1) await one.pass(AFTER);
    // Under "Choir" stand the songs, which the one folder has, and what is for the board, which the other has.
    expect([...to.files.keys()].filter((name) => name.startsWith('Choir/'))).toContain('Choir/board only.txt');
    expect([await where('Choir 2026'), await where('Choir'), await where('Work')]).toEqual([undefined, undefined, 'Work']);
  });
});

describe('a folder with nothing of ours in it', () => {
  it('is none, also once a pass looked and the one file that an earlier release had found there is gone', async () => {
    const [from, to] = [oldAccount(), newAccount()];
    from.put('Documents/cv.txt', OURS);
    to.folders.add('Documents');
    to.put('Documents/cv.txt', THEIRS);
    to.put('Documents/diary.txt', 'nobody’s business');
    const one = migration(from, to);
    await one.pass();
    // As an earlier release wrote the row: it did not look which file it was.
    await q(`UPDATE item SET target_ref = jsonb_build_object('id', target_ref->>'id') WHERE tenant_id = $1`, [TENANT]);
    expect(await where('Documents')).toBeUndefined();
    to.files.delete('Documents/cv.txt');
    for (let passes = 0; passes < 2; passes += 1) await one.pass();
    expect((await q('SELECT target_ref FROM item WHERE tenant_id = $1', [TENANT]))[0]).toEqual({ target_ref: { id: 'Documents/cv.txt', taken: null } });
    expect(await where('Documents'), 'her diary is all that is in it').toBeUndefined();
  });
});
