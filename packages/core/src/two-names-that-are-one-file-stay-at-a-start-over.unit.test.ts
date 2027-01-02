// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * TWO NAMES THAT ARE ONE FILE STAY AT A START OVER (workplan 0190 T10, 2027-01-02), as at the press for old copies (0058 T32, ADR-0030 §4).
 *
 * In the old account *Photos* got the name *Archive*, and a new folder *photos* came with files of the same names. In a new account on a disk that counts no
 * capitals, under a server that has names of its own, the two are one folder. So the old copies of the first are the copies of the second by now. Then somebody
 * threw those of *photos* away in the old account, and ours may be the only ones. Starting over keeps them for that reason. And it removed the old copies of
 * the first, whose files are in *Archive* still: with each of those the last copy of another file went.
 *
 * The real pass, the real reading, the real writer, and a server that does this (`overADiskWithoutCapitals`).
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, confirmStartOver, orderStartOver, readStartOver, type FileFolder, type FileSource, type RawFileItem } from '@openmig/shared';
import { webdavFiles } from './__testing__/file-accounts.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';
import { runFileSync } from './dav-sync.ts';
import { carryOutStartOver } from './start-over.ts';
import { readTheOldAccount } from './what-the-old-account-holds.ts';

const TENANT = asTenantId('0190a610-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0190a610-e29b-41d4-a716-446655440002');
const dirOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')));

beforeEach(() => {
  for (const say of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
});
afterEach(() => void vi.restoreAllMocks());

/** An old account that gives each file a number, and its migration to a server. */
function migration(options: Parameters<typeof webdavFiles>[1]) {
  const files = new Map<string, { path: string; text: string }>();
  const source = {
    refStaysWithFile: true,
    listFolders: async () => [...new Set(['', ...[...files.values()].map(({ path }) => dirOf(path))])].map((path) => ({ path })),
    listSince: async (folder: FileFolder) => ({
      items: [...files]
        .filter(([, { path }]) => dirOf(path) === folder.path)
        .map(([sourceRef, { path, text }]) => ({
          item: { path, sourceRef, name: path.slice(path.lastIndexOf('/') + 1), isDirectory: false, size: text.length, contentHash: `h:${text}`, etag: `h:${text}`, modifiedAt: '2026-11-01T09:00:00.000Z' },
        })),
      nextCursor: { value: 'c' },
    }),
    listKeys: async (folder: FileFolder) => [...files.values()].map(({ path }) => path).filter((path) => dirOf(path) === folder.path),
    fetch: async (item: RawFileItem['item']) => ({ item, content: new TextEncoder().encode(files.get(item.sourceRef!)!.text) }),
  } as unknown as FileSource;
  const [ledger, cursors] = [new MemoryLedger(), new MemoryCursorStore()];
  const of = { cursors, tenantId: TENANT, mappingId: MAPPING, ledger };
  const there = webdavFiles({ ledger, tenantId: TENANT, mappingId: MAPPING }, options);
  const deps = () => ({ tenantId: TENANT, mappingId: MAPPING, source, target: there.target(), ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true }) as const;
  const aRun = () =>
    carryOutStartOver(
      {
        ...of, beforeEverySwitch: async () => true, wait: async () => undefined,
        open: async () => ({ read: (until, which) => readTheOldAccount('file', deps(), { until, ...which }), target: there.target(), close: async () => undefined }),
      },
      Date.now() + 3_600_000,
    );
  return {
    files, there,
    folder(name: string, many: number): void {
      for (let n = 0; n < many; n += 1) files.set(`id:${name} ${n}`, { path: `${name}/${n}.jpg`, text: `${name} ${n}` });
    },
    rename(from: string, to: string): void {
      for (const file of files.values()) if (dirOf(file.path) === from) file.path = `${to}${file.path.slice(from.length)}`;
    },
    throwAway(name: string): void {
      for (const [id, { path }] of files) if (dirOf(path) === name) files.delete(id);
    },
    pass: () => runFileSync(deps()),
    /** Ordered, counted, confirmed and carried out. */
    async startsOver() {
      await orderStartOver(of, { kinds: ['file'] }, new Date());
      await aRun();
      const counted = (await readStartOver(of))!.counted!;
      await confirmStartOver(of, { countedAt: counted.at, goes: counted.goes }, new Date());
      await aRun();
      const { removed, state } = (await readStartOver(of))!;
      return { state, goes: counted.goes, stays: Object.fromEntries(counted.kinds[0]!.stays.map(({ why, count }) => [why, count])), went: removed?.goes };
    },
    /** What is in it, each once: a file with two names there is told under both. */
    texts: (): string[] => [...new Set(Object.values(there.holds()))].sort(),
  };
}

const AS_IN_THE_STORY = async (options: Parameters<typeof webdavFiles>[1]) => {
  const one = migration(options);
  one.folder('others', 30);
  one.folder('Photos', 4);
  await one.pass();
  one.rename('Photos', 'Archive');
  one.folder('photos', 4);
  await one.pass();
  one.throwAway('photos');
  return one;
};
const LAST_ONES = ['photos 0', 'photos 1', 'photos 2', 'photos 3'];

it('on a disk that counts no capitals the last copies of the one stay, though the other may go', async () => {
  const one = await AS_IN_THE_STORY({ keepsAccents: 'as they come', overADiskWithoutCapitals: true });
  expect(one.texts(), 'the old copies of the first are those of the second by now').toEqual(expect.arrayContaining(LAST_ONES));
  const over = await one.startsOver();
  expect(one.texts()).toEqual(LAST_ONES);
  // Of each of the two names it is said: of the one that the old account has no such file any more, and of the other that nobody knows what lies there.
  expect(over).toEqual({ state: 'ended', goes: 34, stays: { only_copy: 4, no_version: 4 }, went: 34 });
});

it('and where the server keeps the two apart, as a Nextcloud does, only those stay that the old account has no more', async () => {
  const one = await AS_IN_THE_STORY({ keepsAccents: 'as they come' });
  expect(await one.startsOver()).toEqual({ state: 'ended', goes: 38, stays: { only_copy: 4 }, went: 38 });
  expect(one.texts()).toEqual(LAST_ONES);
});

it('a name that differs in a dot at the end is asked about in no way, so both stay where there is another', async () => {
  const one = migration({ keepsAccents: 'as they come', dropsAnEnd: true });
  one.folder('others', 30);
  one.files.set('id:a', { path: 'Work/cv.pdf', text: 'the cv of Ana' });
  await one.pass();
  one.files.set('id:b', { path: 'Work./cv.pdf', text: 'the cv of Bob' });
  await one.pass();
  const over = await one.startsOver();
  expect(over.stays['no_version'] ?? 0).toBeGreaterThan(0);
  for (const text of one.texts()) expect(text).toMatch(/^the cv of/);
});
