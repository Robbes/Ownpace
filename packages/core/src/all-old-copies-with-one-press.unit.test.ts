// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ALL OLD COPIES OF FILES THAT MOVED, WITH ONE PRESS (0058 T31, 2027-01-02; ADR-0030, amended).
 *
 * Somebody gives a folder with forty files another name. Each is copied under its new path, and the forty old copies wait on
 * *Moved in the old account*. The press for one is refused there, for so many at once can also be a mistake in how the old
 * account was read. One press for all of them goes by the number that the old account gives each file.
 *
 * The real pass, the real writer against a WebDAV server that does what a Nextcloud does, and the real gates.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  asMappingId, asTenantId, fileNaturalKeyHash, goesOnAtOnce, oldCopiesOf, orderOldCopies, readOldCopiesOrder, stopOldCopies,
  NO_ANSWER, OLD_COPIES_REMOVED_KEY, STOPPED_BY_HAND, type FileFolder, type FileSource, type RawFileItem,
} from '@openmig/shared';
import { applyRelocation, autoApplyRelocations } from './apply-deletion.ts';
import { runFileSync } from './dav-sync.ts';
import { apartFromEachOther, OLD_COPIES_AT_ONCE, removeOldCopiesAsOrdered, SILENT_IN_A_ROW, wentByTheBooks, type OldCopiesDeps } from './old-copies.ts';
import { CopiesOnADisk } from './two-names-in-one.ts';
import { cirruxDrive, webdavFiles } from './__testing__/file-accounts.ts';
import { killedAt, LOST } from './__testing__/killed-at.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('00580031-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('00580031-e29b-41d4-a716-446655440002');
const ALL_DAY = () => Date.now() + 24 * 3_600_000;

beforeEach(() => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const dirOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));

/** An old account that gives each file a number, and its migration to a WebDAV server. */
function migration(options: Parameters<typeof webdavFiles>[1] = { keepsAccents: 'in one way' }, instead?: ReturnType<typeof cirruxDrive>) {
  const files = new Map<string, { path: string; text: string }>();
  const source = {
    refStaysWithFile: true,
    listFolders: async () => [...new Set(['', ...[...files.values()].map(({ path }) => dirOf(path))])].map((path) => ({ path })),
    listSince: async (folder: FileFolder) => ({
      items: [...files]
        .filter(([, { path }]) => dirOf(path) === folder.path)
        .map(([id, { path, text }]) => ({ item: { path, name: path.slice(path.lastIndexOf('/') + 1), isDirectory: false, size: text.length, contentHash: `h:${text}`, etag: `h:${text}`, modifiedAt: '2026-11-01T00:00:00Z', sourceRef: id } })),
      nextCursor: { value: 'c' },
    }),
    listKeys: async (folder: FileFolder) => [...files.values()].map(({ path }) => path).filter((path) => dirOf(path) === folder.path),
    fetch: async (item: RawFileItem['item']) => ({ item, content: new TextEncoder().encode(files.get(item.sourceRef!)!.text) }),
  } as unknown as FileSource;
  const [ledger, cursors] = [new MemoryLedger(), new MemoryCursorStore()];
  const of = { cursors, tenantId: TENANT, mappingId: MAPPING };
  // Another account than a Nextcloud does what the cases that name it ask of it.
  const there = (instead ?? webdavFiles({ ledger, tenantId: TENANT, mappingId: MAPPING }, options)) as ReturnType<typeof webdavFiles>;
  const deps = { ...of, domain: 'file', ledger, target: there.target(), stillTheAuthority: async () => true } as const;
  const list = () => ledger.listMoves(TENANT, MAPPING, 'file');
  const open = async () => (await list()).filter(({ acknowledgedAt }) => acknowledgedAt === undefined);
  return {
    files, there, ledger, of, deps, list, open,
    /** A folder with so many files, each with something else in it. */
    folder(name: string, many: number): void {
      for (let n = 0; n < many; n += 1) files.set(`id:${name} ${n}`, { path: `${name}/${n}.jpg`, text: `${name} ${n}` });
    },
    /** What its owner gives it in the old account. */
    renameTheFolder(from: string, to: string): void {
      for (const file of files.values()) if (dirOf(file.path) === from) file.path = `${to}${file.path.slice(from.length)}`;
    },
    pass: () => runFileSync({ tenantId: TENANT, mappingId: MAPPING, source, target: there.target(), ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true }),
    /** The press: what the page counts on the list, and what it sends. */
    press: async () => orderOldCopies(of, oldCopiesOf(await open()), new Date()),
    carryOut: (more: Partial<OldCopiesDeps> = {}, until = ALL_DAY()) => removeOldCopiesAsOrdered({ ...deps, ...more }, until),
    order: () => readOldCopiesOrder(of),
    pressForOne: (path: string) => applyRelocation(deps, fileNaturalKeyHash(path)),
    /** How many copies stand in a folder there. */
    standIn: (folder: string) => Object.keys(there.holds()).filter((path) => dirOf(path) === folder).length,
  };
}

/** The same new account, whose removals go by way of `how`. */
function withRemovals<T extends object>(target: T, how: (remove: () => Promise<unknown>) => Promise<unknown>): T {
  return new Proxy(target, {
    get(it, name) {
      const value = Reflect.get(it, name, it) as unknown;
      if (typeof value !== 'function') return value;
      const call = (...args: unknown[]) => (value as (...given: unknown[]) => unknown).apply(it, args);
      return name === 'removeItem' ? (...args: unknown[]) => how(() => call(...args) as Promise<unknown>) : call;
    },
  });
}

/** Forty files in a folder that got another name, and each has its new copy. */
async function aRenamedFolder(from = 'photos', to = 'Photos', options?: Parameters<typeof webdavFiles>[1]) {
  const one = migration(options);
  one.folder(from, 40);
  await one.pass();
  one.renameTheFolder(from, to);
  await one.pass();
  return one;
}

describe('one press for the old copies of a folder that got another name', () => {
  it.each([['only other capitals', 'photos', 'Photos'], ['another name', 'Photos', 'Photos 2026']])('removes each of them, and nothing else: %s', async (_what, from, to) => {
    const one = await aRenamedFolder(from, to);
    expect([one.standIn(from), one.standIn(to)]).toEqual([40, 40]);
    // The press for one is no way out: that many at once is taken for a mistake.
    expect(await one.pressForOne(`${from}/0.jpg`)).toMatchObject({ ok: false, code: 'mass_relocation_suspected' });

    expect(await one.press()).toMatchObject({ count: 40, removed: 0, stayed: [], state: 'going' });
    expect(await one.carryOut()).toMatchObject({ removed: 40, stayed: 0, ended: 'done' });
    expect([one.standIn(from), one.standIn(to)]).toEqual([0, 40]);
    expect(await one.order()).toMatchObject({ count: 40, removed: 40, stayed: [], state: 'done', endedAt: expect.any(String) });
    expect(await one.open()).toEqual([]);
    expect((await one.list()).map(({ decided }) => decided)).toEqual(Array(40).fill('applied'));
  });

  it('and the passes after it bring nothing back, and tell of nothing', async () => {
    const one = await aRenamedFolder();
    await one.press();
    await one.carryOut();
    for (let n = 0; n < 3; n += 1) expect(await one.pass()).toMatchObject({ created: 0, updated: 0, failed: 0 });
    expect([one.standIn('photos'), one.standIn('Photos')]).toEqual([0, 40]);
    expect(await one.open()).toEqual([]);
    expect((await one.ledger.listDeletions(TENANT, MAPPING, 'file')).filter(({ acknowledgedAt }) => acknowledgedAt === undefined)).toEqual([]);
    // And an order is carried out once.
    expect(await one.carryOut()).toBeUndefined();
  });

  it('a file that somebody keeps in two folders has two numbers, so neither of its copies goes', async () => {
    const one = migration();
    one.folder('photos', 40);
    one.files.set('id:twin', { path: 'for Ana/0.jpg', text: 'photos 0' });
    one.files.set('id:third', { path: 'for Bob/0.jpg', text: 'photos 0' });
    await one.pass();
    one.renameTheFolder('photos', 'Photos');
    await one.pass();
    expect(await one.press()).toMatchObject({ count: 40 });
    expect(await one.carryOut()).toMatchObject({ removed: 40, stayed: 0 });
    expect(one.there.holds()).toMatchObject({ 'for Ana/0.jpg': 'photos 0', 'for Bob/0.jpg': 'photos 0', 'Photos/0.jpg': 'photos 0' });
    expect(one.standIn('photos')).toBe(0);
  });
});

describe('what it leaves where it is', () => {
  it('a copy that somebody changed there, and one whose new copy is gone. Each is counted by why', async () => {
    const one = await aRenamedFolder();
    one.there.has('photos/3.jpg', 'somebody drew on it');
    one.there.loses('Photos/5.jpg');
    one.there.loses('Photos/6.jpg');
    await one.press();
    expect(await one.carryOut()).toMatchObject({ removed: 37, stayed: 3, ended: 'done' });
    expect(one.there.holds()).toMatchObject({ 'photos/3.jpg': 'somebody drew on it', 'photos/5.jpg': 'photos 5', 'photos/6.jpg': 'photos 6' });
    expect(one.standIn('photos')).toBe(3);
    expect(await one.order()).toMatchObject({ removed: 37, state: 'done', stayed: [{ code: 'relocation_unconfirmed', count: 2 }, { code: 'edited_on_target', count: 1 }] });
    // They are on the list still, each with a press of its own.
    expect((await one.open()).map(({ displayName }) => displayName).sort()).toEqual(['3.jpg', '5.jpg', '6.jpg']);
  });

  it('a copy whose new one somebody worked on there, or replaced: it is the only one that still holds what came over', async () => {
    const one = await aRenamedFolder();
    one.there.has('Photos/4.jpg', 'somebody drew on the new one');
    one.there.loses('Photos/8.jpg');
    one.there.has('Photos/8.jpg', 'another photo of theirs');
    await one.press();
    expect(await one.carryOut()).toMatchObject({ removed: 38, stayed: 2, ended: 'done' });
    expect(one.there.holds()).toMatchObject({
      'photos/4.jpg': 'photos 4', 'Photos/4.jpg': 'somebody drew on the new one', 'photos/8.jpg': 'photos 8', 'Photos/8.jpg': 'another photo of theirs',
    });
    expect(await one.order()).toMatchObject({ stayed: [{ code: 'relocation_unconfirmed', count: 2 }] });
  });

  it.each([
    ['a Nextcloud', () => undefined],
    ['Cirrux Drive', () => cirruxDrive()],
  ])('every one of them, where its owner saw all of it twice and threw the new folder away as a whole: %s', async (_where, account) => {
    const one = migration(undefined, account());
    one.folder('photos', 12);
    await one.pass();
    one.renameTheFolder('photos', 'album');
    await one.pass();
    expect([one.standIn('photos'), one.standIn('album')]).toEqual([12, 12]);
    one.there.throwsAway('album');
    expect(await one.press()).toMatchObject({ count: 12 });
    expect(await one.carryOut()).toMatchObject({ removed: 0, stayed: 12, ended: 'done' });
    expect(await one.order()).toMatchObject({ stayed: [{ code: 'relocation_unconfirmed', count: 12 }] });
    expect([one.standIn('photos'), one.standIn('album')]).toEqual([12, 0]);
  });

  it('and that is so for the press for one as well', async () => {
    const one = migration();
    one.folder('others', 40);
    one.files.set('id:cv', { path: 'Work/cv.pdf', text: 'my cv' });
    await one.pass();
    one.files.get('id:cv')!.path = 'Job/cv.pdf';
    await one.pass();
    one.there.has('Job/cv.pdf', 'something else');
    expect(await one.pressForOne('Work/cv.pdf')).toMatchObject({ ok: false, code: 'relocation_unconfirmed', reason: expect.stringContaining('changed the new copy') });
    expect(one.there.holds()).toMatchObject({ 'Work/cv.pdf': 'my cv', 'Job/cv.pdf': 'something else' });
  });

  it('the press for one, where the server drops a dot at the end, keeps capitals apart, and tells no version later', async () => {
    const one = migration({ keepsAccents: 'as they come', dropsAnEnd: true, looksAtNoCondition: true, tellsNoVersionLater: true });
    one.folder('others', 40);
    one.files.set('id:cv', { path: 'Work./cv.pdf', text: 'my cv' });
    one.files.set('id:map', { path: 'Trips/map.pdf', text: 'a map' });
    await one.pass();
    one.files.get('id:cv')!.path = 'Work/cv.pdf';
    one.files.get('id:map')!.path = '2026/map.pdf';
    await one.pass();
    const pdfs = () => Object.keys(one.there.holds()).filter((path) => path.endsWith('.pdf')).sort();
    expect(pdfs(), 'one copy of the one, and two of the other').toEqual(['2026/map.pdf', 'Trips/map.pdf', 'Work./cv.pdf']);
    expect(await one.pressForOne('Work./cv.pdf')).toMatchObject({ ok: false, code: 'relocation_unconfirmed', reason: expect.stringContaining('one file under two names') });
    expect(await one.pressForOne('Trips/map.pdf')).toMatchObject({ ok: true });
    expect(pdfs()).toEqual(['2026/map.pdf', 'Work./cv.pdf']);
  });

  it('a file that was changed as it moved is not among them: its old copy holds what it was before', async () => {
    const one = migration();
    one.folder('photos', 40);
    await one.pass();
    one.renameTheFolder('photos', 'Photos');
    one.files.get('id:photos 1')!.text = 'changed on the way';
    await one.pass();
    expect((await one.open()).filter(({ sameFile }) => !sameFile).map(({ displayName }) => displayName)).toEqual(['1.jpg']);
    expect(await one.press()).toMatchObject({ count: 39 });
    expect(await one.carryOut()).toMatchObject({ removed: 39, stayed: 0 });
    expect(one.there.holds()).toMatchObject({ 'photos/1.jpg': 'photos 1', 'Photos/1.jpg': 'changed on the way' });
    expect(one.standIn('photos')).toBe(1);
  });

  it('a file under whose new name its owner had put a file of their own there: ours is the old copy alone', async () => {
    const one = migration();
    one.folder('photos', 40);
    await one.pass();
    one.renameTheFolder('photos', 'Photos');
    one.there.has('Photos/2.jpg', 'photos 2');
    await one.pass();
    // Theirs is no copy of ours, whatever is in it. So nothing says that ours could go.
    expect(await one.ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash('Photos/2.jpg'))).toMatchObject({ status: 'adopted' });
    expect((await one.open()).map(({ displayName }) => displayName)).not.toContain('2.jpg');
    expect(await one.press()).toMatchObject({ count: 39 });
    expect(await one.carryOut()).toMatchObject({ removed: 39, stayed: 0 });
    expect(one.there.holds()).toMatchObject({ 'photos/2.jpg': 'photos 2', 'Photos/2.jpg': 'photos 2' });
    expect(one.standIn('photos')).toBe(1);
  });

  it('what is told as moved after the press, and what somebody said to leave', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T10:00:00Z') });
    const one = migration();
    one.folder('photos', 40);
    one.folder('music', 10);
    await one.pass();
    one.renameTheFolder('photos', 'Photos');
    await one.pass();
    await one.press();
    vi.setSystemTime(new Date('2027-01-02T10:05:00Z'));
    one.renameTheFolder('music', 'Music');
    await one.pass();
    expect(await one.ledger.resolveMove(TENANT, MAPPING, fileNaturalKeyHash('photos/7.jpg'), 'keep')).toBe(true);
    expect(await one.carryOut()).toMatchObject({ removed: 39, stayed: 0, ended: 'done' });
    expect([one.standIn('photos'), one.standIn('music'), one.standIn('Music')]).toEqual([1, 10, 10]);
    // And the press after it is for those.
    expect(await one.press()).toMatchObject({ count: 10, removed: 0, state: 'going' });
    expect(await one.carryOut()).toMatchObject({ removed: 10, ended: 'done' });
    expect([one.standIn('music'), one.standIn('Music')]).toEqual([0, 10]);
  });

  // A disk that takes both names for one: the second copy was written over the first, or is a second name for it. There is one file, and the
  // old name would take it along. Some small servers pass the conditions of a request by as well.
  const ONE_FILE = { onAWindowsDisk: true, looksAtNoCondition: true } as const;
  it.each([
    ['other capitals', 'photos', 'Photos', ONE_FILE],
    ['other capitals, and a version from the content', 'photos', 'Photos', { ...ONE_FILE, versionOfContent: true }],
    ['two small letters with one capital', 'νίκος', 'νίκοσ', { ...ONE_FILE, versionOfContent: true }],
    ['a dot less at the end', 'photos.', 'photos', ONE_FILE],
    ['a space less at the end, and a version from the content', 'photos ', 'photos', { ...ONE_FILE, versionOfContent: true }],
    ['two names with a version each, over one file', 'photos', 'Photos', { overADiskWithoutCapitals: true }],
  ] as const)('every one of them, where the server takes both names for one: %s', async (_what, from, to, disk) => {
    const one = await aRenamedFolder(from, to, { keepsAccents: 'as they come', ...disk });
    const before = one.there.holds();
    await one.press();
    expect(await one.carryOut()).toMatchObject({ removed: 0, stayed: 40, ended: 'done' });
    expect(await one.order()).toMatchObject({ stayed: [{ code: 'relocation_unconfirmed', count: 40 }] });
    expect(one.there.holds()).toMatchObject(before);
    expect(one.there.asked.filter((what) => what.startsWith('DELETE'))).toEqual([]);
  });

  it('and so for the press for one, where the two names can be one file there, and not where they cannot', async () => {
    const one = migration({ keepsAccents: 'as they come', overADiskWithoutCapitals: true });
    one.folder('others', 40);
    one.files.set('id:cv', { path: 'work/cv.pdf', text: 'my cv' });
    one.files.set('id:map', { path: 'trips/map.pdf', text: 'a map' });
    await one.pass();
    one.files.get('id:cv')!.path = 'Work/cv.pdf';
    one.files.get('id:map')!.path = '2026/map.pdf';
    await one.pass();
    expect(await one.pressForOne('work/cv.pdf')).toMatchObject({ ok: false, code: 'relocation_unconfirmed', reason: expect.stringContaining('differ only in capitals for one') });
    expect(await one.pressForOne('trips/map.pdf')).toMatchObject({ ok: true });
    expect(one.there.holds()).toMatchObject({ 'work/cv.pdf': 'my cv', 'Work/cv.pdf': 'my cv', '2026/map.pdf': 'a map' });
    expect(one.there.holds()).not.toHaveProperty(['trips/map.pdf']);
  });

  it('the one of the two that stands where the file is now: after a switch that was undone a copy can stand under another name than its row\'s', async () => {
    const one = migration();
    one.folder('others', 40);
    one.files.set('id:cv', { path: 'a.pdf', text: 'my cv' });
    await one.pass();
    one.files.get('id:cv')!.path = 'b.pdf';
    await one.pass();
    const rowOf = (path: string) => [...one.ledger.rows].find(([, { naturalKey }]) => naturalKey === path)!;
    const [[oldKey, old], [newKey, now]] = [rowOf('a.pdf'), rowOf('b.pdf')];
    one.ledger.rows.set(oldKey, { ...old, targetId: now.targetId!, targetVersion: now.targetVersion! });
    one.ledger.rows.set(newKey, { ...now, targetId: old.targetId!, targetVersion: old.targetVersion! });
    expect(await one.pressForOne('a.pdf')).toMatchObject({ ok: false, code: 'relocation_unconfirmed', reason: expect.stringContaining('the name that the file has now') });
    expect(await one.press()).toMatchObject({ count: 1 });
    expect(await one.carryOut()).toMatchObject({ removed: 0, stayed: 1 });
    expect(one.there.holds()).toMatchObject({ 'a.pdf': 'my cv', 'b.pdf': 'my cv' });
  });

  it('a copy that is a third name\'s as well: the folder moved, and then back to its first place in other capitals', async () => {
    const one = migration({ keepsAccents: 'as they come', onAWindowsDisk: true });
    one.folder('photos', 12);
    await one.pass();
    one.renameTheFolder('photos', 'album');
    await one.pass();
    expect(await one.press()).toMatchObject({ count: 12 });
    one.renameTheFolder('album', 'Photos');
    await one.pass();
    // What stands there under the newest name is the first copy, so its row is no copy of ours, and no row is told as moved there.
    expect(await one.ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash('Photos/3.jpg'))).toMatchObject({ status: 'adopted' });
    expect(oldCopiesOf(await one.open())).toEqual([]);
    expect(await one.carryOut()).toMatchObject({ removed: 0, ended: 'done' });
    expect([one.standIn('photos'), one.standIn('album')]).toEqual([12, 12]);
  });

  it('and the question whether the server counts capitals is put only where two names can be one file', async () => {
    const one = migration({ keepsAccents: 'as they come', overADiskWithoutCapitals: true });
    one.folder('photos', 12);
    await one.pass();
    one.renameTheFolder('photos', 'album');
    await one.pass();
    await one.press();
    expect(await one.carryOut()).toMatchObject({ removed: 12, stayed: 0 });
    // Asked for under an odd name, such a server would have that name in its list from then on.
    expect(Object.keys(one.there.holds()).sort()).toEqual(Array.from({ length: 12 }, (_, n) => `album/${n}.jpg`).sort());
  });

  it('a copy whose name has no letter to turn, where the two names can be one: that is not to be told, so it stays', async () => {
    const one = migration({ keepsAccents: 'as they come', overADiskWithoutCapitals: true });
    for (let n = 0; n < 12; n += 1) one.files.set(`id:${n}`, { path: `photos/${2000 + n}`, text: `photo ${n}` });
    await one.pass();
    one.renameTheFolder('photos', 'Photos');
    await one.pass();
    await one.press();
    expect(await one.carryOut()).toMatchObject({ removed: 0, stayed: 12 });
    expect(one.standIn('Photos')).toBe(12);
  });

  it('and what somebody worked on there, where the server would remove it all the same', async () => {
    const one = await aRenamedFolder('photos', 'Photos 2026', { keepsAccents: 'as they come', looksAtNoCondition: true });
    one.there.has('photos/3.jpg', 'somebody drew on it');
    await one.press();
    expect(await one.carryOut()).toMatchObject({ removed: 39, stayed: 1 });
    expect(one.there.holds()).toMatchObject({ 'photos/3.jpg': 'somebody drew on it' });
  });
});

describe('when it stops', () => {
  it('after the few that were on their way, at the press of whoever ordered it', async () => {
    const one = await aRenamedFolder();
    await one.press();
    let removed = 0;
    const answer = await one.carryOut({ onRemoved: async () => void ((removed += 1) === 3 && (await stopOldCopies(one.of, new Date()))) });
    expect(answer).toMatchObject({ removed: OLD_COPIES_AT_ONCE, ended: 'by_hand' });
    expect(one.standIn('photos')).toBe(36);
    expect(await one.order()).toMatchObject({ count: 40, removed: 4, state: 'stopped', stoppedBecause: STOPPED_BY_HAND });
    // It stays stopped, until somebody presses again.
    expect(await one.carryOut()).toBeUndefined();
    expect(await one.press()).toMatchObject({ count: 36, removed: 0, state: 'going' });
    expect(await one.carryOut()).toMatchObject({ removed: 36, ended: 'done' });
  });

  it('also where it was pressed again since: that is another order, and the next pass begins with it', async () => {
    const one = await aRenamedFolder();
    await one.press();
    let removed = 0;
    const again = async () => {
      if ((removed += 1) !== OLD_COPIES_AT_ONCE) return;
      await stopOldCopies(one.of, new Date());
      expect(await one.press()).toMatchObject({ count: 36, state: 'going' });
    };
    expect(await one.carryOut({ onRemoved: again })).toMatchObject({ removed: 4, ended: 'by_hand' });
    expect(await one.order()).toMatchObject({ count: 36, removed: 0, state: 'going' });
    expect(await one.carryOut()).toMatchObject({ removed: 36, ended: 'done' });
    expect(await one.order()).toMatchObject({ count: 36, removed: 36, state: 'done' });
  });

  it('when its time in a pass is up, and the next pass goes on with the rest', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T10:00:00Z') });
    const one = await aRenamedFolder();
    await one.press();
    const until = Date.now() + 10_000;
    // A second for each, so three times four of them: the last four were begun in time.
    const answer = await one.carryOut({ onRemoved: async () => void vi.setSystemTime(Date.now() + 1_000) }, until);
    expect(answer).toMatchObject({ removed: 12, ended: 'goes_on' });
    expect(await one.order()).toMatchObject({ removed: 12, state: 'going' });
    expect(await one.carryOut({}, Date.now() + 10_000)).toMatchObject({ removed: 28, ended: 'done' });
    expect(await one.order()).toMatchObject({ count: 40, removed: 40, state: 'done' });
  });

  it('when the pass is told to stop, and then it goes on once the migration runs again', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T10:00:00Z') });
    const one = await aRenamedFolder();
    await one.press();
    const answer = await one.carryOut({ whyItStops: async () => 'paused', onRemoved: async () => void vi.setSystemTime(Date.now() + 4_000) });
    expect(answer).toMatchObject({ removed: 4, ended: 'goes_on', because: 'paused' });
    expect(await one.order()).toMatchObject({ removed: 4, state: 'going' });
    expect(await one.carryOut()).toMatchObject({ removed: 36, ended: 'done' });
  });

  it('one that the new account does not answer about stays, and the others go', async () => {
    const one = await aRenamedFolder();
    one.there.answersNothing.add('photos/9.jpg');
    await one.press();
    expect(await one.carryOut()).toMatchObject({ removed: 39, stayed: 1, ended: 'done' });
    expect(await one.order()).toMatchObject({ stayed: [{ code: NO_ANSWER, count: 1 }], state: 'done' });
    expect(one.there.holds()).toHaveProperty(['photos/9.jpg'], 'photos 9');
  });

  it('and where it answers about none, it ends, and the rest is as it was', async () => {
    const one = await aRenamedFolder();
    await one.press();
    one.there.answersNothing.add('everything');
    // Five in a row, and those that were asked beside the last of them.
    expect(SILENT_IN_A_ROW).toBe(5);
    expect(await one.carryOut()).toMatchObject({ removed: 0, stayed: 2 * OLD_COPIES_AT_ONCE, ended: 'stopped', because: NO_ANSWER });
    expect(one.standIn('photos')).toBe(40);
    expect(await one.order()).toMatchObject({ state: 'stopped', stoppedBecause: NO_ANSWER });
    one.there.answersNothing.clear();
    expect(await one.press()).toMatchObject({ count: 40, state: 'going' });
    expect(await one.carryOut()).toMatchObject({ removed: 40, ended: 'done' });
  });

  it('after the switch, and where the list of what is gone looks wrong: then none goes', async () => {
    const one = await aRenamedFolder();
    await one.press();
    expect(await one.carryOut({ stillTheAuthority: async () => false })).toMatchObject({ removed: 0, ended: 'stopped', because: 'after_cutover' });
    expect(one.standIn('photos')).toBe(40);

    const other = migration();
    other.folder('photos', 40);
    other.folder('music', 40);
    await other.pass();
    other.renameTheFolder('photos', 'Photos');
    for (let n = 0; n < 40; n += 1) other.files.delete(`id:music ${n}`);
    for (let n = 0; n < 3; n += 1) await other.pass();
    await other.press();
    expect(await other.carryOut()).toMatchObject({ removed: 0, ended: 'stopped', because: 'mass_deletion_suspected' });
    expect(other.standIn('photos')).toBe(40);
  });
});

describe('a few at a time (T32)', () => {
  it('as many as a pass copies, and never more', async () => {
    const one = await aRenamedFolder();
    await one.press();
    let [now, most] = [0, 0];
    const target = withRemovals(one.deps.target, async (remove) => {
      most = Math.max(most, (now += 1));
      await new Promise((done) => setTimeout(done, 1));
      return remove().finally(() => void (now -= 1));
    });
    expect(await one.carryOut({ target })).toMatchObject({ removed: 40, stayed: 0, ended: 'done' });
    expect(most).toBe(OLD_COPIES_AT_ONCE);
  });

  it('one that the server says no to for the sake of another beside it is asked once more by itself', async () => {
    const one = await aRenamedFolder();
    await one.press();
    let now = 0;
    const target = withRemovals(one.deps.target, async (remove) => {
      if ((now += 1) > 1) {
        await new Promise((done) => setTimeout(done, 1));
        now -= 1;
        throw new Error('HTTP 423: the folder is locked');
      }
      await new Promise((done) => setTimeout(done, 5));
      return remove().finally(() => void (now -= 1));
    });
    expect(await one.carryOut({ target })).toMatchObject({ removed: 40, stayed: 0, ended: 'done' });
    expect([one.standIn('photos'), one.standIn('Photos')]).toEqual([0, 40]);
  });

  it('and no error is logged for it: it went', async () => {
    const one = await aRenamedFolder();
    await one.press();
    let first = true;
    const target = withRemovals(one.deps.target, async (remove) => {
      if (!first) return remove();
      first = false;
      throw new Error('HTTP 423: the folder is locked');
    });
    vi.mocked(console.error).mockClear();
    expect(await one.carryOut({ target })).toMatchObject({ removed: 40, stayed: 0 });
    expect(console.error).not.toHaveBeenCalled();
  });

  /** What was sent for each old copy, and who is asked before. A removal that fails takes `takes` of the clock. */
  const nothingAnswers = (one: Awaited<ReturnType<typeof aRenamedFolder>>, sent: number[], takes: number) =>
    withRemovals(one.deps.target, async () => {
      const at = Date.now();
      sent.push(at);
      await new Promise((done) => setTimeout(done, 1));
      vi.setSystemTime(Math.max(Date.now(), at + takes));
      throw new Error('HTTP 504');
    });

  it('it is not asked once more after a Stop, after the migration was paused, or after its time was up', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T10:00:00Z') });
    const began = Date.now();
    const MINUTE = 60_000;
    const stopped = await aRenamedFolder();
    await stopped.press();
    let sent: number[] = [];
    const target = withRemovals(stopped.deps.target, async () => {
      sent.push(Date.now());
      if (sent.length === OLD_COPIES_AT_ONCE) await stopOldCopies(stopped.of, new Date());
      throw new Error('HTTP 423: the folder is locked');
    });
    expect(await stopped.carryOut({ target })).toMatchObject({ removed: 0, ended: 'by_hand' });
    expect([sent.length, stopped.standIn('photos')]).toEqual([OLD_COPIES_AT_ONCE, 40]);

    const paused = await aRenamedFolder();
    await paused.press();
    sent = [];
    const whyItStops = async () => (Date.now() - began > MINUTE / 2 ? 'no_longer_runs' : null);
    expect(await paused.carryOut({ target: nothingAnswers(paused, sent, MINUTE), whyItStops })).toMatchObject({ ended: 'goes_on', because: 'no_longer_runs' });
    expect(sent).toHaveLength(OLD_COPIES_AT_ONCE);

    const late = await aRenamedFolder();
    await late.press();
    sent = [];
    expect(await late.carryOut({ target: nothingAnswers(late, sent, 5 * MINUTE) }, Date.now() + 4 * MINUTE)).toMatchObject({ ended: 'goes_on' });
    expect(sent).toHaveLength(OLD_COPIES_AT_ONCE);
    // And it got further all the same, so that such an order has an end.
    expect(await late.order()).toMatchObject({ removed: 0, stayed: [{ code: NO_ANSWER, count: OLD_COPIES_AT_ONCE }], state: 'going' });
  });

  it('nor after an answer that is about all of them', async () => {
    const one = await aRenamedFolder();
    await one.press();
    // The first of the four goes and can not be written down. The three beside it got a no.
    let [written, sent] = [0, 0];
    const ledger = new Proxy(one.ledger, {
      get(it, name) {
        const value = Reflect.get(it, name, it) as unknown;
        if (name === 'applyRelocation') return async (...args: Parameters<MemoryLedger['applyRelocation']>) => (written += 1) > 1 && it.applyRelocation(...args);
        return typeof value === 'function' ? (value as (...given: unknown[]) => unknown).bind(it) : value;
      },
    });
    const target = withRemovals(one.deps.target, async (remove) => {
      if ((sent += 1) > 1) throw new Error('HTTP 423: the folder is locked');
      return remove();
    });
    expect(await one.carryOut({ target, ledger })).toMatchObject({ ended: 'stopped', because: 'removed_not_recorded' });
    expect([sent, one.standIn('photos')]).toEqual([OLD_COPIES_AT_ONCE, 39]);
  });

  /** Rows as the books have them: each old copy with the name of its new one, and where the two stand. */
  const books = (...rows: ReadonlyArray<readonly [key: string, place: string, movedTo?: string]>) => ({
    tenantId: TENANT, mappingId: MAPPING, domain: 'file' as const,
    ledger: {
      find: async (_tenant: unknown, _mapping: unknown, _domain: unknown, key: string) => {
        const row = rows.find(([one]) => one === key);
        return row && { naturalKeyHash: row[0], targetId: row[1], ...(row[2] !== undefined ? { movedToNaturalKeyHash: row[2] } : {}) };
      },
    } as never,
  });

  it.each([
    ['four that have nothing to do with each other go together', [['a', 'x/1', 'A'], ['b', 'x/2', 'B'], ['c', 'x/3', 'C'], ['d', 'x/4', 'D'], ['A', 'X/1'], ['B', 'X/2'], ['C', 'X/3'], ['D', 'X/4']], 4],
    ['a file that went on: the new copy of the one is the old copy of the other', [['a', 'x/1', 'b'], ['b', 'x/2', 'c'], ['c', 'x/3', 'C'], ['C', 'X/3'], ['d', 'x/4', 'D'], ['D', 'X/4']], 1],
    ['two that changed places', [['a', 'x/1', 'b'], ['b', 'x/2', 'a'], ['c', 'x/3', 'C'], ['C', 'X/3'], ['d', 'x/4', 'D'], ['D', 'X/4']], 1],
    ['two with one new copy', [['a', 'x/1', 'A'], ['A', 'X/1'], ['b', 'x/2', 'B'], ['B', 'X/2'], ['c', 'x/3', 'A'], ['d', 'x/4', 'D'], ['D', 'X/4']], 2],
    ['two places that a disk can take for one', [['a', 'x/1', 'A'], ['A', 'y/Ärzte.pdf'], ['b', 'Y/a\u0308RZTE.pdf.', 'B'], ['B', 'z/2'], ['c', 'x/3', 'C'], ['C', 'X/3'], ['d', 'x/4', 'D'], ['D', 'X/4']], 1],
    ['one whose new copy the books do not know goes by itself', [['a', 'x/1', 'A'], ['A', 'X/1'], ['b', 'x/2', 'B'], ['B', 'X/2'], ['c', 'x/3', 'nowhere'], ['d', 'x/4', 'D'], ['D', 'X/4']], 2],
    ['also where it is the first', [['a', 'x/1'], ['b', 'x/2', 'B'], ['B', 'X/2'], ['c', 'x/3', 'C'], ['C', 'X/3'], ['d', 'x/4', 'D'], ['D', 'X/4']], 1],
  ] as const)('%s', async (_what, rows, together) => {
    const four = ['a', 'b', 'c', 'd'];
    expect(await apartFromEachOther(books(...rows), four)).toEqual(four.slice(0, together));
  });
});

/**
 * NO OTHER FILE'S COPY GOES WITH ONE (T32). A server that has names of its own over a disk without capitals holds one file where
 * *Photos/1.jpg* and *photos/1.jpg* stand in its list. So an old copy can be what another file has there by now, and its only copy.
 */
describe('where the copy of another file can be the same one on a disk', () => {
  const OVER_A_DISK = { keepsAccents: 'as they come', overADiskWithoutCapitals: true } as const;
  const theTextsThere = (one: ReturnType<typeof migration>) => new Set(Object.values(one.there.holds()));

  it('a folder got another name, and a new one has nearly the name that it had', async () => {
    const one = migration(OVER_A_DISK);
    one.folder('Photos', 12);
    one.folder('others', 60);
    await one.pass();
    one.renameTheFolder('Photos', 'Archive');
    for (let n = 0; n < 12; n += 1) one.files.set(`id:new ${n}`, { path: `photos/${n}.jpg`, text: `new ${n}` });
    await one.pass();
    expect(theTextsThere(one)).toContain('new 7');
    expect(await one.pressForOne('Photos/7.jpg')).toMatchObject({ ok: false, code: 'relocation_unconfirmed', reason: expect.stringContaining('Another file has a copy') });
    expect(await one.press()).toMatchObject({ count: 12 });
    expect(await one.carryOut()).toMatchObject({ removed: 0, stayed: 12, ended: 'done' });
    for (let n = 0; n < 12; n += 1) expect(theTextsThere(one)).toContain(`new ${n}`);
  });

  it.each([['Photos', 'photos'], ['Straße', 'STRAẞE']])('two folders got another name, and the second has nearly the first name of the other: %s and %s', async (first, its) => {
    const one = migration(OVER_A_DISK);
    one.folder(first, 12);
    one.folder('Camera', 12);
    await one.pass();
    one.renameTheFolder(first, 'Archive');
    one.renameTheFolder('Camera', its);
    await one.pass();
    await one.press();
    await one.carryOut();
    for (let n = 0; n < 12; n += 1) expect(theTextsThere(one)).toContain(`Camera ${n}`);
  });

  it('a file that landed beside the NEW copy: each folder is asked about that has another one in it', async () => {
    // The account keeps capitals apart. Beneath `usb/` is a disk that does not.
    let at = '';
    const one = migration({ keepsAccents: 'as they come', get overADiskWithoutCapitals() { return at.startsWith('usb/') ? true : undefined; } } as never);
    const plain = one.there.target.bind(one.there);
    one.there.target = () => {
      const target = plain() as unknown as { httpClient: { request: (asked: { url: string }) => Promise<unknown> } };
      const inner = target.httpClient.request;
      target.httpClient = { request: (asked) => ((at = decodeURIComponent(new URL(asked.url).pathname).slice('/remote.php/dav/files/ana/'.length)), inner(asked)) };
      return target as never;
    };
    one.folder('Camera', 12);
    await one.pass();
    one.renameTheFolder('Camera', 'usb/photos');
    await one.pass();
    for (let n = 0; n < 12; n += 1) one.files.set(`id:bob ${n}`, { path: `usb/Photos/${n}.jpg`, text: `Bob ${n}` });
    await one.pass();
    expect(theTextsThere(one), 'what came over is in the old copy alone').toContain('Camera 7');
    expect(await one.press()).toMatchObject({ count: 12 });
    await one.carryOut({ target: one.there.target() });
    for (let n = 0; n < 12; n += 1) expect(theTextsThere(one)).toContain(`Camera ${n}`);
  });

  it('a name that differs in a dot at the end: what the server says of capitals says nothing of that', async () => {
    const one = migration({ keepsAccents: 'as they come', dropsAnEnd: true, looksAtNoCondition: true, tellsNoVersionLater: true });
    one.folder('others', 40);
    one.files.set('id:a', { path: 'Work./cv.pdf', text: 'the cv of Ana' });
    await one.pass();
    one.files.get('id:a')!.path = 'Ana/cv.pdf';
    one.files.set('id:b', { path: 'Work/cv.pdf', text: 'the cv of Bob' });
    await one.pass();
    expect(await one.pressForOne('Work./cv.pdf')).toMatchObject({ ok: false, code: 'relocation_unconfirmed' });
    expect(theTextsThere(one)).toContain('the cv of Bob');
  });

  it('where the books can not be read for a moment the order goes on, and they are read again', async () => {
    const one = await aRenamedFolder('photos', 'album');
    await one.press();
    let asked = 0;
    const ledger = new Proxy(one.ledger, {
      get(it, name) {
        const value = Reflect.get(it, name, it) as unknown;
        if (name === 'whereCopiesStand' && (asked += 1) === 1) return () => Promise.reject(new Error('Connection terminated unexpectedly'));
        return typeof value === 'function' ? (value as (...given: unknown[]) => unknown).bind(it) : value;
      },
    });
    expect(await one.carryOut({ ledger })).toMatchObject({ removed: 40, stayed: 0, ended: 'done' });
    expect(asked).toBe(2);
  });

  it('where a target knows its files by an id, two ids are one where they are the same', async () => {
    const stand = [['a', 'aB1'], ['b', 'Ab1'], ['c', 'aB1']].map(([naturalKeyHash, targetId]) => ({ naturalKeyHash: naturalKeyHash!, targetId: targetId! }));
    const by = (path: boolean) => new CopiesOnADisk({ whereCopiesStand: async () => stand }, TENANT, MAPPING, 'file', path).besides(stand[0]!, { naturalKeyHash: 'x', targetId: 'x' });
    expect([await by(false), await by(true)]).toEqual([['aB1'], ['Ab1', 'aB1']]);
  });

  it('unattended, where all copies stand is read once for a pass', async () => {
    const one = migration();
    one.folder('others', 200);
    one.folder('photos', 30);
    await one.pass();
    one.renameTheFolder('photos', 'album');
    await one.pass();
    const reads = vi.spyOn(one.ledger, 'whereCopiesStand');
    const of = { ...one.deps, target: one.there.target(), autoApplyRelocations: true } as const;
    expect((await autoApplyRelocations(of, new Date(Date.now() + 60_000).toISOString())).applied).toHaveLength(30);
    expect(reads).toHaveBeenCalledTimes(1);
  });

  it('at a server that keeps the two apart they all go', async () => {
    const one = migration();
    one.folder('Photos', 12);
    await one.pass();
    one.renameTheFolder('Photos', 'Archive');
    for (let n = 0; n < 12; n += 1) one.files.set(`id:new ${n}`, { path: `photos/${n}.jpg`, text: `new ${n}` });
    await one.pass();
    await one.press();
    expect(await one.carryOut()).toMatchObject({ removed: 12, stayed: 0, ended: 'done' });
    expect([one.standIn('Photos'), one.standIn('photos'), one.standIn('Archive')]).toEqual([0, 12, 12]);
  });

  it('a copy that another row names as its own stays, whatever the server says of names', async () => {
    const one = await aRenamedFolder('photos', 'album');
    const [[key, row]] = [[...one.ledger.rows].find(([, { naturalKey }]) => naturalKey === 'photos/3.jpg')!];
    const other = 'f'.repeat(64);
    one.ledger.rows.set(key.replace(row.naturalKeyHash, other), { ...row, naturalKeyHash: other, naturalKey: 'else/3.jpg', movedToNaturalKeyHash: undefined } as never);
    await one.press();
    expect(await one.carryOut()).toMatchObject({ removed: 39, stayed: 1, ended: 'done' });
    expect(one.there.holds()).toHaveProperty(['photos/3.jpg'], 'photos 3');
  });
});

/** What the passes keep of the order, as the tick reads it. */
const keptOf = async ({ of }: ReturnType<typeof migration>): Promise<string | undefined> => (await of.cursors.get(TENANT, MAPPING, OLD_COPIES_REMOVED_KEY))?.value;

describe('whether the next round need not wait for the schedule', () => {
  beforeEach(() => void vi.useFakeTimers({ now: Date.parse('2027-01-02T09:00:00.000Z'), toFake: ['Date'] }));
  afterEach(() => void vi.useRealTimers());
  /** A round in which each removal takes a second, and that may take this many. */
  const aRound = async (one: Awaited<ReturnType<typeof aRenamedFolder>>, seconds: number, more: Partial<OldCopiesDeps> = {}) => {
    const began = new Date();
    const did = await one.carryOut({ onRemoved: async () => void vi.setSystemTime(Date.now() + 1_000), ...more }, Date.now() + seconds * 1_000);
    return { did, atOnce: goesOnAtOnce(await keptOf(one), began) };
  };

  it('it need not where its time was up, round after round, until each was asked', async () => {
    const one = await aRenamedFolder('photos', 'album');
    await one.press();
    const rounds: unknown[] = [];
    for (let n = 0; n < 9; n += 1) {
      vi.setSystemTime(Date.now() + 60_000);
      const { did, atOnce } = await aRound(one, 10);
      if (did === undefined) break;
      rounds.push([did.ended, atOnce]);
    }
    expect(rounds).toEqual([...Array(rounds.length - 1).fill(['goes_on', true]), ['done', false]]);
    expect(rounds.length, 'it took several').toBeGreaterThan(2);
    expect([one.standIn('photos'), one.standIn('album')]).toEqual([0, 40]);
  });

  it('it waits once another pass has begun, for that one said nothing of its own', async () => {
    const one = await aRenamedFolder('photos', 'album');
    await one.press();
    const { atOnce } = await aRound(one, 10);
    expect([atOnce, goesOnAtOnce(await keptOf(one), new Date()), goesOnAtOnce(await keptOf(one), null)]).toEqual([true, false, true]);
  });

  it('it waits where the round came to none of them, was told to stop, or somebody stopped the order', async () => {
    const one = await aRenamedFolder('photos', 'album');
    await one.press();
    expect(await aRound(one, 0)).toEqual({ did: { removed: 0, stayed: 0, ended: 'goes_on' }, atOnce: false });
    // Somebody pauses the migration while four of them go. That is asked every half a minute.
    const paused = await aRound(one, 600, { whyItStops: async () => 'paused', onRemoved: async () => void vi.setSystemTime(Date.now() + 20_000) });
    expect(paused).toMatchObject({ did: { ended: 'goes_on', because: 'paused' }, atOnce: false });
    const stopped = await aRound(one, 10, { onRemoved: async () => void (await stopOldCopies(one.of, new Date())) });
    expect(stopped).toMatchObject({ did: { ended: 'by_hand' }, atOnce: false });
  });

  it('and what cannot be read is no reason to run', () => {
    const later = '2027-01-02T10:00:00.000Z';
    for (const kept of [undefined, '', 'null', '7', '"goesOnAt"', '{"goesOnAt":', '{"goesOnAt":7}', '{"goesOnAt":"soon"}', JSON.stringify({ goesOnAt: later, endedAt: later })]) {
      expect(goesOnAtOnce(kept, new Date('2027-01-02T09:00:00.000Z')), String(kept)).toBe(false);
    }
  });
});

/** Eight files, a pass that is killed at each thing that it does outside itself, and then what somebody does. */
describe('a pass that is killed, wherever that is', () => {
  const MANY = 8;
  const settle = async (): Promise<void> => {
    for (let n = 0; n < 30; n += 1) await new Promise((done) => setImmediate(done));
  };

  it.each(['it goes on', 'somebody stops it', 'somebody stops it, and presses again'] as const)('the number is right, and each removal has its record once: %s', async (then) => {
    const wrong: string[] = [];
    let tried = 0;
    for (const lost of LOST) {
      for (let nth = 1, ended = false; !ended; nth += 1) {
        const one = migration();
        one.folder('photos', MANY);
        await one.pass();
        one.renameTheFolder('photos', 'Photos');
        await one.pass();
        await one.press();
        const records: string[] = [];
        // As the service keeps them: one that a pass was cut off at gets a record only where it has none.
        const store = {
          onRemoved: async ({ naturalKeyHash, since }: Parameters<NonNullable<OldCopiesDeps['onRemoved']>>[0]) =>
            void (since !== undefined && records.includes(naturalKeyHash) ? undefined : records.push(naturalKeyHash)),
        };
        const death = killedAt(nth, lost);
        const pass = one.carryOut({
          cursors: death.through('cursors', one.of.cursors), ledger: death.through('ledger', one.ledger), target: death.through('target', one.there.target()),
          onRemoved: (removed) => death.through('records', store).onRemoved(removed),
        });
        ended = await Promise.race([pass.then(() => true), death.isDead.then(() => false)]);
        if (ended) break;
        tried += 1;
        await settle();
        const asADoorTellsIt = { ...one.of, wentOf: wentByTheBooks(one.ledger, TENANT, MAPPING) };
        const goneThen = MANY - one.standIn('photos');
        /** For how many the order is that stands at the end: the first, or a second one for what was left. */
        let its = MANY;
        if (then !== 'it goes on' && (await one.order())?.state === 'going') {
          const told = (await stopOldCopies(asADoorTellsIt, new Date()))!;
          // One that went and could not be written down is counted once a pass asks about it again.
          const written = (await one.list()).filter(({ decided }) => decided === 'applied').length;
          if (told.removed !== written) wrong.push(`${death.did[nth - 1]}, ${lost}: ${written} went by the books, and it told ${told.removed}`);
          if (then === 'somebody stops it, and presses again' && oldCopiesOf(await one.open()).length > 0) its = (await one.press()).count;
        }
        await one.carryOut(store);
        const order = (await readOldCopiesOrder(asADoorTellsIt))!;
        const gone = MANY - one.standIn('photos');
        const applied = (await one.list()).filter(({ decided }) => decided === 'applied').map(({ naturalKeyHash }) => naturalKeyHash);
        const at = `${death.did[nth - 1]}, ${lost}, ${goneThen} gone by then`;
        if (then === 'it goes on' && (order.removed !== MANY || order.state !== 'done')) wrong.push(`${at}: at the end it tells ${JSON.stringify(order)}`);
        if (then !== 'somebody stops it' && (order.count !== its || order.removed !== gone - (MANY - its))) wrong.push(`${at}: of ${its} it tells ${order.removed}`);
        if (one.standIn('Photos') !== MANY) wrong.push(`${at}: a new copy went`);
        if (records.length !== new Set(records).size) wrong.push(`${at}: a second record`);
        if (applied.some((key) => !records.includes(key))) wrong.push(`${at}: one without a record`);
      }
    }
    expect(wrong).toEqual([]);
    expect(tried, 'it was killed somewhere at all').toBeGreaterThan(100);
  }, 90_000);
});

describe('an order', () => {
  it('that was stopped right after a pass was killed tells how many went, by the books', async () => {
    const one = await aRenamedFolder();
    await one.press();
    // The worker dies once the first few are gone and written down, and before they are counted.
    let noted = 0;
    const cursors = new Proxy(one.of.cursors, {
      get(it, name) {
        const value = Reflect.get(it, name, it) as unknown;
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => (name === 'set' && (noted += 1) > 2 ? new Promise(() => undefined) : (value as (...given: unknown[]) => unknown).apply(it, args));
      },
    });
    void one.carryOut({ cursors });
    await vi.waitFor(() => expect(one.standIn('photos')).toBe(36));
    await vi.waitFor(async () => expect((await one.list()).filter(({ decided }) => decided === 'applied')).toHaveLength(4));
    const asADoorTellsIt = { ...one.of, wentOf: wentByTheBooks(one.ledger, TENANT, MAPPING) };
    expect(await stopOldCopies(asADoorTellsIt, new Date())).toMatchObject({ removed: 4, state: 'stopped' });
    expect(await readOldCopiesOrder(asADoorTellsIt)).toMatchObject({ count: 40, removed: 4, state: 'stopped' });
  });

  it('that is given while the last few of the one before are on their way counts them too, and each has its record', async () => {
    const one = await aRenamedFolder();
    await one.press();
    const records: string[] = [];
    const onRemoved: OldCopiesDeps['onRemoved'] = async ({ naturalKeyHash }) => void records.push(naturalKeyHash);
    let sent = 0;
    const target = withRemovals(one.deps.target, async (remove) => {
      if ((sent += 1) === 1) {
        await stopOldCopies(one.of, new Date());
        expect(await one.press()).toMatchObject({ count: 40, state: 'going' });
      } else await vi.waitFor(async () => expect((await one.order())?.state).toBe('going'));
      return remove();
    });
    await one.carryOut({ target, onRemoved });
    expect(await one.carryOut({ onRemoved })).toMatchObject({ ended: 'done' });
    expect(await one.order()).toMatchObject({ count: 40, removed: 40, stayed: [], state: 'done' });
    expect(new Set(records).size).toBe(40);
  });

  it('is for the rows that the page showed: one that is beyond doubt since waits for the next press', async () => {
    const one = migration();
    one.folder('photos', 40);
    await one.pass();
    one.renameTheFolder('photos', 'album');
    one.files.get('id:photos 1')!.text = 'changed on the way';
    await one.pass();
    expect(await one.press()).toMatchObject({ count: 39 });
    one.files.get('id:photos 1')!.text = 'photos 1';
    await one.pass();
    expect(oldCopiesOf(await one.open()), 'now it is as sure as the others').toHaveLength(40);
    expect(await one.carryOut()).toMatchObject({ removed: 39, stayed: 0, ended: 'done' });
    expect(Object.keys(one.there.holds()).filter((path) => path.startsWith('photos/'))).toEqual(['photos/1.jpg']);
    expect(await one.press()).toMatchObject({ count: 1 });
    expect(await one.carryOut()).toMatchObject({ removed: 1 });
  });

  it('counts each of them, also where the program was killed on the way', async () => {
    const one = await aRenamedFolder();
    await one.press();
    let removed = 0;
    const killed = one.carryOut({
      onRemoved: async () => {
        if ((removed += 1) === 10) throw new Error('killed');
      },
    });
    await expect(killed).rejects.toThrow('killed');
    // Twelve are gone. The last four were on their way, and the next pass finds in the books what became of them.
    expect(one.standIn('photos')).toBe(28);
    expect(await one.order()).toMatchObject({ removed: 8, state: 'going' });
    expect(await one.carryOut()).toMatchObject({ removed: 32, ended: 'done' });
    expect(await one.order()).toMatchObject({ count: 40, removed: 40, state: 'done' });
  });

  it('and where only some of the few were gone by then', async () => {
    const one = await aRenamedFolder();
    await one.press();
    let asked = 0;
    // It stands still while the second four are under way: two of them went, and of the two others nothing was ever heard.
    void one.carryOut({ target: withRemovals(one.deps.target, async (remove) => ((asked += 1) > 6 ? new Promise(() => undefined) : remove())) });
    await vi.waitFor(async () => expect(one.standIn('photos')).toBe(34));
    await vi.waitFor(async () => expect((await one.list()).filter(({ decided }) => decided === 'applied')).toHaveLength(6));
    expect(await one.order()).toMatchObject({ removed: 4, state: 'going' });
    // Those that went without a record get it now.
    const records: string[] = [];
    expect(await one.carryOut({ onRemoved: async ({ naturalKeyHash }) => void records.push(naturalKeyHash) })).toMatchObject({ removed: 36, ended: 'done' });
    expect(await one.order()).toMatchObject({ count: 40, removed: 40, stayed: [], state: 'done' });
    expect(new Set(records).size).toBe(36);
  });

  it('removes nothing where it is not known any more for which rows it was', async () => {
    const one = await aRenamedFolder();
    await one.press();
    const { OLD_COPIES_LISTED_KEY } = await import('@openmig/shared');
    await one.of.cursors.set(TENANT, MAPPING, OLD_COPIES_LISTED_KEY, { value: '' });
    expect(await one.carryOut()).toMatchObject({ removed: 0, ended: 'stopped', because: 'list_changed' });
    expect(one.standIn('photos')).toBe(40);
  });

  it('is one at a time: a second press while it goes is the same one', async () => {
    const one = await aRenamedFolder();
    const first = await one.press();
    expect(await one.press()).toEqual(first);
    expect(await stopOldCopies(one.of, new Date())).toMatchObject({ state: 'stopped', stoppedBecause: STOPPED_BY_HAND });
    // Stopped twice is stopped once, and the next one is another one, however soon.
    expect(await stopOldCopies(one.of, new Date('2030-01-01'))).toMatchObject({ state: 'stopped' });
    expect((await one.press()).orderedAt > first.orderedAt).toBe(true);
  });

  it('stays when all is read from the beginning, and is no order where it cannot be read', async () => {
    const one = await aRenamedFolder();
    await one.press();
    await one.of.cursors.startOver!(TENANT, MAPPING);
    expect(await one.order()).toMatchObject({ count: 40, state: 'going' });
    const { OLD_COPIES_ORDERED_KEY } = await import('@openmig/shared');
    for (const value of ['', '{', 'null', '[]', '{"at":1}']) {
      await one.of.cursors.set(TENANT, MAPPING, OLD_COPIES_ORDERED_KEY, { value });
      expect(await one.order(), value).toBeUndefined();
      expect(await one.carryOut(), value).toBeUndefined();
    }
    expect(one.standIn('photos')).toBe(40);
  });
});
