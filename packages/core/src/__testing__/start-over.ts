// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A migration of files that can start over (workplan 0190): an old account that gives each file a number, and a new one that looks before it
 * removes. The real pass copies, and the real order is kept and carried out. What the writers of the real providers do is theirs to prove.
 */
import {
  asMappingId, asTenantId, confirmStartOver, fileNaturalKeyHash, hasAnotherName, orderStartOver, readStartOver, stopStartOver,
  type DiscoveryDomain, type FileFolder, type FileSource, type FileTargetWriter, type PlaceMade, type PlaceRemoval, type RawFileItem, type RemovalResult, type TargetPlaces,
} from '@openmig/shared';
import { runFileSync } from '../dav-sync.ts';
import { carryOutStartOver, type StartOverDeps } from '../start-over.ts';
import { readTheOldAccount } from '../what-the-old-account-holds.ts';
import { MemoryCursorStore, MemoryLedger } from './memory.ts';

export const TENANT = asTenantId('01900000-e29b-41d4-a716-446655440001');
export const MAPPING = asMappingId('01900000-e29b-41d4-a716-446655440002');
const dirOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

interface There {
  text: string;
  version: string;
}

export function startingOver({ numbered = true }: { readonly numbered?: boolean } = {}) {
  const old = new Map<string, { path: string; text: string }>();
  const there = new Map<string, There>();
  const folders = new Set<string>();
  const [asked, changes]: [string[], string[]] = [[], []];
  const state = {
    /** Folders of the old account that cannot be listed. */
    refuses: new Set<string>(),
    /** What the new account does before it answers about a path, and what it throws. */
    before: undefined as ((what: 'look' | 'remove', path: string) => void | Promise<void>) | undefined,
    guests: new Set<string>(),
    /** What its writer says of a copy that is there and that it leaves, whatever this one would say: `removal` of the real ones has more answers. */
    leaves: new Map<string, RemovalResult>(),
    /** What its owner calls a folder there by now, and the folders that they threw away and made anew. */
    called: new Map<string, string>(),
    anew: new Set<string>(),
    /** What the new account keeps in no bin. */
    forGood: new Set<string>(),
  };
  let n = 0;
  const source = {
    ...(numbered ? { refStaysWithFile: true } : {}),
    listFolders: async () => [...new Set(['', ...[...old.values()].map(({ path }) => dirOf(path))])].map((path) => ({ path, name: nameOf(path) })),
    listSince: async (folder: FileFolder, cursor?: unknown) => {
      if (state.refuses.has(folder.path)) throw new Error('503 not now');
      // Nothing changed since the last time, so from a cursor it names nothing.
      if (cursor !== undefined) return { items: [], nextCursor: { value: 'c' } };
      return {
        items: [...old].filter(([, { path }]) => dirOf(path) === folder.path).map(([id, { path, text }]) => ({
          item: { path, name: nameOf(path), isDirectory: false, size: text.length, etag: `h:${text}`, modifiedAt: '2026-11-01T00:00:00Z', ...(numbered ? { sourceRef: id } : {}) },
        })),
        nextCursor: { value: 'c' },
      };
    },
    fetch: async (item: RawFileItem['item']) => ({ item, content: new TextEncoder().encode([...old.values()].find(({ path }) => path === item.path)!.text) }),
  } as unknown as FileSource;

  let tell: ((made: PlaceMade) => Promise<void>) | undefined;
  const removal = async (path: string, options: { readonly expectedTargetVersion?: string; readonly onlyLook?: boolean } = {}): Promise<RemovalResult> => {
    asked.push(`${options.onlyLook ? 'look' : 'remove'} ${path}`);
    await state.before?.(options.onlyLook ? 'look' : 'remove', path);
    if (options.expectedTargetVersion === undefined) return { unversioned: true };
    const file = there.get(path);
    if (!file) return options.onlyLook ? { gone: true } : { kind: 'binned' };
    if (file.version !== options.expectedTargetVersion) return { conflicted: true };
    if (state.guests.has(path)) return { keptForGuests: true };
    if (state.leaves.has(path)) return state.leaves.get(path)!;
    if (!options.onlyLook) {
      changes.push(path);
      there.delete(path);
    }
    return { kind: state.forGood.has(path) ? 'deleted' : 'binned' };
  };
  const target = {
    looksBeforeItRemoves: true as const,
    ensureDirectory: async ({ path }: FileFolder) => {
      for (const [depth, at] of path.split('/').map((_, i, all) => [i, all.slice(0, i + 1).join('/')] as const)) {
        if (at === '' || folders.has(at)) continue;
        folders.add(at);
        await tell?.({ targetId: at, name: nameOf(at), depth, madeAs: 'by us' });
      }
      return path;
    },
    upsertFile: async (_folder: string, raw: RawFileItem, options?: { readonly overwrite?: boolean }) => {
      const { path } = raw.item;
      if (there.has(path) && !options?.overwrite) return { targetId: path, created: false, adopted: true };
      there.set(path, { text: new TextDecoder().decode(raw.content), version: `"${(n += 1)}"` });
      return { targetId: path, created: !options?.overwrite, targetVersion: there.get(path)!.version, ...(options?.overwrite ? { updated: true } : {}) };
    },
    findFileByNaturalKey: async (_folder: string, path: string) => (there.has(path) ? path : undefined),
    removeItem: removal,
    tellWhatYouMake: (to: (made: PlaceMade) => Promise<void>) => { tell = to; },
    removePlace: async (path: string, { onlyLook, was }: NonNullable<Parameters<TargetPlaces['removePlace']>[1]> = {}): Promise<PlaceRemoval> => {
      if (!folders.has(path)) return { stays: 'gone' };
      if (hasAnotherName(state.called.get(path) ?? nameOf(path), was?.name) || (was?.madeAs !== undefined && state.anew.has(path))) return { stays: 'another_one' };
      const inIt = [...folders].filter((one) => dirOf(one) === path && one !== '');
      if ([...there.keys()].some((one) => dirOf(one) === path)) return { stays: 'not_empty' };
      if (inIt.length > 0) return { stays: 'not_empty', onlyPlaces: inIt };
      if (!onlyLook) folders.delete(path);
      return { removed: 'binned' };
    },
    placesOf: async ({ path }: { readonly path: string }) => path.split('/').map((_, i, all) => all.slice(0, i + 1).join('/')).filter((at) => folders.has(at)).map((at, depth) => ({ targetId: at, name: state.called.get(at) ?? nameOf(at), depth })),
  } as unknown as FileTargetWriter;

  const cursors = new MemoryCursorStore();
  const ledger = new MemoryLedger();
  ledger.cursors = cursors;
  // With the books, as the doors of both editions have them: an order that ends takes the row of the one that was being removed with it.
  const of = { cursors, tenantId: TENANT, mappingId: MAPPING, ledger };
  const passDeps = { tenantId: TENANT, mappingId: MAPPING, source, target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true };
  const ALL_DAY = () => Date.now() + 24 * 3_600_000;
  // No two presses at one moment, and by the clock that the rows are written with.
  let clock = 0;
  const now = () => new Date((clock = Math.max(Date.now(), clock + 1)));
  const carryOut = (more: Partial<StartOverDeps> = {}, until = ALL_DAY()) =>
    carryOutStartOver(
      {
        ...of, ledger, beforeEverySwitch: async () => true,
        open: async (domain: DiscoveryDomain) => ({ read: (stops, which) => readTheOldAccount(domain, passDeps, { until: stops, ...which }), target, close: async () => undefined }),
        // Nobody waits here for a server that is slow to show a change.
        wait: async () => undefined,
        ...more,
      },
      until,
    );
  return {
    old, there, folders, asked, changes, state, ledger, cursors, of, target, passDeps, carryOut, now,
    pass: () => runFileSync(passDeps),
    row: (path: string) => ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash(path)),
    put: (path: string, text = path) => void old.set(`id:${path}`, { path, text }),
    /** Its owner works on it in the new account, or puts something there. */
    writes: (path: string, text: string) => void there.set(path, { text, version: `"${(n += 1)}"` }),
    /** As of a migration from before 2027-01-02: no folder is known as made by us. */
    async nobodyWroteItDown() {
      for (const { targetId } of await ledger.placesMade(TENANT, MAPPING, 'file')) await ledger.forgetPlaceMade(TENANT, MAPPING, 'file', targetId);
    },
    told: () => readStartOver(of),
    press: () => orderStartOver(of, { kinds: ['file'] }, now()),
    stop: () => stopStartOver(of, now()),
    async confirm() {
      const counted = (await readStartOver(of))!.counted!;
      return confirmStartOver(of, { countedAt: counted.at, goes: counted.goes }, now());
    },
    /** The whole of it: press, count, confirm, remove. */
    async startsOver(between?: () => void | Promise<void>) {
      await this.press();
      await carryOut();
      await between?.();
      await this.confirm();
      await carryOut();
      return (await readStartOver(of))!;
    },
  };
}
