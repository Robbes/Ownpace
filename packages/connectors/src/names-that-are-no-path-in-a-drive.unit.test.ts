// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * NAMES THAT ARE NO PATH, IN A DRIVE (workplan 0042 T11, 2026-12-31).
 *
 * Google Drive knows a file by its id. Two files in one folder may have the same name, which
 * three times *Untitled document* soon has; two folders may; and a slash may stand in a name.
 * Everything here goes by a path, and what it did with those was:
 *
 *  - two files of one name: the second was written over the first, and every pass after that
 *    wrote them over each other again. Nothing was said, and one of the two was never there;
 *  - two folders of one name: the first was read twice, the other never. Nothing was said;
 *  - a slash in a folder's name: the folder was looked for as two and not found, so nothing
 *    in it was copied, and no pass could say that a deletion or a move was one;
 *  - a file and a folder of one name (T13): in the new account one of the two could not be, and
 *    where that was the folder, nothing in it was copied.
 *
 * Now every file has a path of its own, the same on every pass. What a pass does with them is
 * in core (`two-files-of-one-name.unit.test.ts`).
 */

import { describe, expect, it } from 'vitest';
import { ADrive, DOCUMENT, FOLDER, type Kept } from './__testing__/a-drive.ts';
import { GoogleDriveSource } from './google-drive-source.ts';
import type { GoogleDriveSourceConfig } from './google-drive-source.types.ts';

const day = (n: number): string => `2026-08-${String(n).padStart(2, '0')}T10:00:00.000Z`;
/** A file put in Drive on that day of August. */
const file = (id: string, name: string, born: number, more: Partial<Kept> = {}): Kept => ({ id, name, createdTime: day(born), modifiedTime: day(born), ...more });
const folder = (id: string, name: string, ...parents: string[]): Kept => ({ id, name, mimeType: FOLDER, createdTime: day(1), ...(parents.length ? { parents } : {}) });

const sourceOf = (drive: ADrive, config: GoogleDriveSourceConfig = {}) => new GoogleDriveSource(drive.transport, { baseUrl: 'https://drive.test/v3', ...config });
/** Every file of every folder, by its Drive id. */
async function paths(drive: ADrive, config: GoogleDriveSourceConfig = {}, since?: Date): Promise<Record<string, string>> {
  const source = sourceOf(drive, config);
  const found: Record<string, string> = {};
  for (const one of await source.listFolders()) {
    const { items } = await source.listSince(one, undefined, since ? { since } : undefined);
    for (const { item } of items) {
      expect(found[item.sourceRef!], `${item.sourceRef} is listed twice`).toBeUndefined();
      found[item.sourceRef!] = item.path;
      expect(item.path.endsWith(item.name!), 'its name is the end of its path').toBe(true);
    }
  }
  return found;
}

describe('files of one name in one folder', () => {
  it('each have a path of their own: the oldest keeps the name, the next get a number before the ending', async () => {
    const drive = new ADrive(file('c', 'scan.pdf', 9), file('a', 'scan.pdf', 3), file('b', 'scan.pdf', 5), file('d', 'other.pdf', 1));
    expect(await paths(drive)).toEqual({ a: 'scan.pdf', b: 'scan (2).pdf', c: 'scan (3).pdf', d: 'other.pdf' });
  });

  it.each([
    ['archive.tar.gz', 'archive.tar (2).gz'],
    ['Untitled', 'Untitled (2)'],
    ['.profile', '.profile (2)'],
    ['Offer 12/2026.pdf', 'Offer 12/2026 (2).pdf'],
    ['v1.2/notes', 'v1.2/notes (2)'],
    ['v1.2/.profile', 'v1.2/.profile (2)'],
  ])('%s and %s', async (name, second) => {
    expect(await paths(new ADrive(file('a', name, 1), file('b', name, 2)))).toEqual({ a: name, b: second });
  });

  it('never take a name that another file there has', async () => {
    const drive = new ADrive(file('a', 'scan.pdf', 1), file('b', 'scan.pdf', 2), file('c', 'scan (2).pdf', 3), file('d', 'scan (2).pdf', 4), file('e', 'scan.pdf', 5));
    expect(await paths(drive)).toEqual({ a: 'scan.pdf', b: 'scan (3).pdf', c: 'scan (2).pdf', d: 'scan (2) (2).pdf', e: 'scan (4).pdf' });
  });

  it('keep it in whatever order Drive lists them, and go by the id where they are of one age', async () => {
    const drive = new ADrive(...['q', 'z', 'm', 'b'].map((id) => file(id, 'photo.jpg', 4)));
    const first = await paths(drive);
    expect(first).toEqual({ b: 'photo.jpg', m: 'photo (2).jpg', q: 'photo (3).jpg', z: 'photo (4).jpg' });
    drive.listedAs = (files) => [...files].reverse();
    drive.pageSize = 1;
    expect(await paths(drive)).toEqual(first);
  });

  it('all get a number where the copy under their name is not ours, the oldest one that no other ever gets', async () => {
    const drive = new ADrive(folder('f', 'Map'), ...['a', 'b'].flatMap((id, at) => [file(id, 'scan.pdf', at + 1, { parents: ['f'] }), file(`${id}${id}`, 'scan.pdf', at + 1)]), file('c', 'one.pdf', 1));
    const source = sourceOf(drive);
    const asked: string[] = [];
    const notOurs = async (path: string) => { asked.push(path); return path !== 'scan.pdf'; };
    const numbers = ['Map/scan (1).pdf', 'Map/scan (2).pdf'];
    expect((await source.listSince({ path: 'Map' }, undefined, { notOurs })).items.map(({ item }) => item.path)).toEqual(numbers);
    // The copy that counts for neither is a key all the same, or a pass would call it deleted.
    expect(await source.listKeys({ path: 'Map' })).toEqual([...numbers, 'Map/scan.pdf']);
    expect(await source.listKeys({ path: 'Map' }), 'also when it lists for itself').toEqual([...numbers, 'Map/scan.pdf']);
    expect((await source.listSince({ path: '' }, undefined, { notOurs })).items.map(({ item }) => item.path)).toEqual(['scan.pdf', 'scan (2).pdf', 'one.pdf']);
    expect(asked, 'a name of one file is not asked about').not.toContain('one.pdf');

    // Where a file is called that already.
    drive.put(file('d', 'scan (1).pdf', 1, { parents: ['f'] }));
    expect((await source.listSince({ path: 'Map' }, undefined, { notOurs })).items.map(({ item }) => item.path)).toEqual(['Map/scan (0).pdf', 'Map/scan (2).pdf', 'Map/scan (1).pdf']);
  });

  it('are the same keys to `listKeys`, whether it lists for itself or not', async () => {
    const drive = new ADrive(folder('f', 'Map'), file('a', 'Notes', 1, { mimeType: DOCUMENT, parents: ['f'] }), file('b', 'Notes', 2, { mimeType: DOCUMENT, parents: ['f'] }));
    const source = sourceOf(drive, { nativeFilePolicy: 'export-office' });
    const keys = ['Map/Notes.docx', 'Map/Notes (2).docx'];
    await source.listSince({ path: 'Map' });
    expect(await source.listKeys({ path: 'Map' })).toEqual(keys);
    expect(await source.listKeys({ path: 'Map' })).toEqual(keys);
  });

  it('have the same path in a pass over a window as in one over everything', async () => {
    const drive = new ADrive(folder('f', 'Old things'), file('z', 'long ago.pdf', 1, { parents: ['f'] }), file('a', 'scan.pdf', 2), file('b', 'scan.pdf', 20));
    expect(await paths(drive, {}, new Date(day(15)))).toEqual({ b: 'scan (2).pdf' });
    // A folder with nothing of late in it is asked about once, as it was.
    expect(drive.asked.filter((q) => q.includes("'f' in parents") && q.includes('mimeType!='))).toHaveLength(1);
  });
});

describe('Google documents of one name', () => {
  it('get their number before the ending of what they are exported as, and name the same document’s other names', async () => {
    const drive = new ADrive(file('a', 'Untitled document', 1, { mimeType: DOCUMENT }), file('b', 'Untitled document', 2, { mimeType: DOCUMENT }));
    const { items } = await sourceOf(drive, { nativeFilePolicy: 'export-office' }).listSince({ path: '' });
    expect(items.map(({ item }) => item.path)).toEqual(['Untitled document.docx', 'Untitled document (2).docx']);
    // So that a failure from before the owner chose a format closes (0042 T8 (b)).
    expect(items[0]!.item.formerPaths).toContain('Untitled document');
    expect(items[1]!.item.formerPaths).toContain('Untitled document (2)');
    expect(items[1]!.item.formerPaths).not.toContain('Untitled document');
  });
});

describe('folders of one name', () => {
  it('are one folder, at any depth, with the files of each in it', async () => {
    const drive = new ADrive(
      folder('f1', 'Foto'), folder('f2', 'Foto'),
      folder('g1', '2024', 'f1'), folder('g2', '2024', 'f2'), folder('g3', '2025', 'f2'),
      file('a', 'sea.jpg', 1, { parents: ['f1'] }), file('b', 'wood.jpg', 2, { parents: ['f2'] }), file('c', 'sea.jpg', 3, { parents: ['f2'] }),
      file('d', 'ice.jpg', 4, { parents: ['g1'] }), file('e', 'snow.jpg', 5, { parents: ['g2'] }), file('h', 'sun.jpg', 6, { parents: ['g3'] }),
    );
    expect((await sourceOf(drive).listFolders()).map(({ path }) => path)).toEqual(['', 'Foto', 'Foto/2024', 'Foto/2025']);
    expect(await paths(drive)).toEqual({
      a: 'Foto/sea.jpg', b: 'Foto/wood.jpg', c: 'Foto/sea (2).jpg',
      d: 'Foto/2024/ice.jpg', e: 'Foto/2024/snow.jpg', h: 'Foto/2025/sun.jpg',
    });
  });

  it('hold a file that lies in both of them once', async () => {
    const drive = new ADrive(folder('f1', 'Foto'), folder('f2', 'Foto'), file('a', 'sea.jpg', 1, { parents: ['f1', 'f2'] }));
    expect(await paths(drive)).toEqual({ a: 'Foto/sea.jpg' });
  });
});

describe('a slash in a name', () => {
  it('is a dash in a folder’s, so that what is in it is found', async () => {
    const drive = new ADrive(
      folder('t', 'Tax 2024/2025'), folder('u', 'Q1/Q2', 't'), folder('v', 'Tax 2024-2025'),
      file('a', 'return.pdf', 1, { parents: ['t'] }), file('b', 'sales.pdf', 2, { parents: ['u'] }), file('c', 'letter.pdf', 3, { parents: ['v'] }),
    );
    const folders = await sourceOf(drive).listFolders();
    expect(folders).toEqual([{ path: '' }, { path: 'Tax 2024-2025', name: 'Tax 2024-2025' }, { path: 'Tax 2024-2025/Q1-Q2', name: 'Q1-Q2' }]);
    expect(await paths(drive)).toEqual({ a: 'Tax 2024-2025/return.pdf', b: 'Tax 2024-2025/Q1-Q2/sales.pdf', c: 'Tax 2024-2025/letter.pdf' });
  });

  it('is a dash in the path of a file in the bin too, or its copy would not be known', async () => {
    const drive = new ADrive(folder('t', 'Tax 2024/2025'), file('a', 'return.pdf', 1, { parents: ['t'], trashed: true }));
    expect(await sourceOf(drive).listTrashedPaths()).toEqual({ paths: ['Tax 2024-2025/return.pdf'], unnameable: 0 });
  });

  it('stays in a file’s, whose copy stands in a folder of its own since the beginning', async () => {
    expect(await paths(new ADrive(file('a', 'Offer 12/2026.pdf', 1)))).toEqual({ a: 'Offer 12/2026.pdf' });
  });
});

describe('a name, or a part of one, that means here or one folder up in a path (T12)', () => {
  const shared = (...more: Kept[]): ADrive => new ADrive(folder('s', 'Shared'), ...more);
  const inShared = { parents: ['s'] };

  it('has underscores for its dots, so a file stays in the folder it is in', async () => {
    const drive = shared(
      file('a', '..', 1, inShared), file('b', '../../Documents/will.pdf', 2, inShared), file('c', './x.txt', 3, inShared), file('d', 'a\\..\\..\\y.txt', 4, inShared),
      folder('up', '..', 's'), folder('here', '.', 's'), folder('w', '..\\..', 's'),
      file('e', 'letter.pdf', 5, { parents: ['up'] }), file('f', 'letter.pdf', 6, { parents: ['here'] }), file('g', 'letter.pdf', 7, { parents: ['w'] }),
    );
    const found = await paths(drive);
    expect(found).toEqual({
      // Beside a folder of that name, so with a number (T13).
      a: 'Shared/__ (1)', b: 'Shared/__/__/Documents/will.pdf', c: 'Shared/_/x.txt', d: 'Shared/a\\__\\__\\y.txt',
      e: 'Shared/__/letter.pdf', f: 'Shared/_/letter.pdf', g: 'Shared/__\\__/letter.pdf',
    });
    for (const path of Object.values(found)) expect(path.split(/[\\/]/).filter((part) => part === '.' || part === '..'), path).toEqual([]);
  });

  it('is a name like the others after that: numbered beside one that has it already, and the same to `listKeys` and in the bin', async () => {
    const drive = shared(file('a', '__', 1, inShared), file('b', '..', 2, inShared));
    expect(await paths(drive)).toEqual({ a: 'Shared/__', b: 'Shared/__ (2)' });
    expect(await sourceOf(drive).listKeys({ path: 'Shared' })).toEqual(['Shared/__', 'Shared/__ (2)']);
    const binned = shared(file('c', '../z.txt', 3, { ...inShared, trashed: true }));
    expect(await sourceOf(binned).listTrashedPaths()).toEqual({ paths: ['Shared/__/z.txt'], unnameable: 0 });
  });

  it('is left alone where dots mean nothing', async () => {
    const names = ['...', '..txt', 'a..b', '.profile', 'v1.', '%2e%2e'];
    const drive = new ADrive(...names.map((name, n) => file(`f${n}`, name, n + 1)));
    expect(Object.values(await paths(drive)).sort()).toEqual([...names].sort());
  });
});

describe('a file beside a folder of its name (T13)', () => {
  it.each([['older', 1, 9], ['younger', 9, 1]])('gives way with a number, though it is the %s one', async (_which, theFile, theFolder) => {
    const drive = new ADrive(file('n', 'Notes', theFile), { ...folder('f', 'Notes'), createdTime: day(theFolder) }, file('a', 'a.txt', 2, { parents: ['f'] }));
    expect(await paths(drive)).toEqual({ n: 'Notes (1)', a: 'Notes/a.txt' });
  });

  it('with the number before the ending, and the next of that name with 2 and 3 as ever', async () => {
    const files = [file('b', 'scan.pdf', 5), file('a', 'scan.pdf', 3), file('c', 'scan.pdf', 7)];
    expect(await paths(new ADrive(...files))).toEqual({ a: 'scan.pdf', b: 'scan (2).pdf', c: 'scan (3).pdf' });
    expect(await paths(new ADrive(...files, folder('f', 'scan.pdf')))).toEqual({ a: 'scan (1).pdf', b: 'scan (2).pdf', c: 'scan (3).pdf' });
  });

  it('never with a number that makes the name of another folder or file there', async () => {
    expect(await paths(new ADrive(file('n', 'Notes', 1), folder('f', 'Notes'), folder('g', 'Notes (1)')))).toEqual({ n: 'Notes (0)' });
    expect(await paths(new ADrive(file('n', 'Notes', 1), folder('f', 'Notes'), folder('g', 'Notes (1)'), file('o', 'Notes (0)', 2)))).toEqual({ n: 'Notes (2)', o: 'Notes (0)' });
    expect(await paths(new ADrive(file('m', 'Notes', 1), file('n', 'Notes', 2), folder('g', 'Notes (2)')))).toEqual({ m: 'Notes', n: 'Notes (3)' });
  });

  it('counts for a document by what it is exported as', async () => {
    const drive = new ADrive(file('d', 'Notes', 1, { mimeType: DOCUMENT }), folder('f', 'Notes'));
    expect(await paths(drive, { nativeFilePolicy: 'export-office' })).toEqual({ d: 'Notes.docx' });
    drive.put(folder('g', 'Notes.docx'));
    expect(await paths(drive, { nativeFilePolicy: 'export-office' })).toEqual({ d: 'Notes (1).docx' });
  });

  it('counts a folder by the name it has in a path, and one that a slash in a file’s name makes', async () => {
    expect(await paths(new ADrive(file('n', '2024-2025', 1), folder('f', '2024/2025')))).toEqual({ n: '2024-2025 (1)' });
    expect(await paths(new ADrive(file('n', 'Offer', 1), file('o', 'Offer/12', 2), file('p', 'Offer/12/2026.pdf', 3)))).toEqual({ n: 'Offer (1)', o: 'Offer/12 (1)', p: 'Offer/12/2026.pdf' });
  });

  it('is the same in every folder, to `listKeys`, and in a pass over a window', async () => {
    const drive = new ADrive(folder('w', 'Work'), file('n', 'Notes', 1, { parents: ['w'] }), folder('f', 'Notes', 'w'), folder('elsewhere', 'Lists'), file('l', 'Lists', 20, { parents: ['w'] }));
    const all = { n: 'Work/Notes (1)', l: 'Work/Lists' };
    expect(await paths(drive)).toEqual(all);
    expect(await sourceOf(drive).listKeys({ path: 'Work' })).toEqual(Object.values(all));
    expect(await paths(drive, {}, new Date(day(1)))).toEqual(all);
  });

  it('asks Drive for nothing more: the walk over the folders has just read them', async () => {
    const drive = new ADrive(file('n', 'Notes', 1), folder('f', 'Notes'), file('a', 'a.txt', 2, { parents: ['f'] }));
    const source = sourceOf(drive);
    const folders = await source.listFolders();
    const read = drive.asked.length;
    for (const one of folders) await source.listSince(one);
    const askedForFolders = drive.asked.slice(read).filter((one) => one.includes(`mimeType='${FOLDER}'`));
    // The one that finds the folder *Notes* by its name.
    expect(askedForFolders).toHaveLength(1);
    // And a folder made since is known to the next walk.
    drive.put(folder('g', 'a.txt', 'f'));
    expect((await source.listSince({ path: 'Notes' })).items.map(({ item }) => item.path)).toEqual(['Notes/a.txt']);
    await source.listFolders();
    expect((await source.listSince({ path: 'Notes' })).items.map(({ item }) => item.path)).toEqual(['Notes/a (1).txt']);
  });

  it('is known without that walk too', async () => {
    const drive = new ADrive(file('n', 'Notes', 1), folder('f', 'Notes'));
    expect((await sourceOf(drive).listSince({ path: '' })).items.map(({ item }) => item.path)).toEqual(['Notes (1)']);
  });
});
