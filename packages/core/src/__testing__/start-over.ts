// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A migration of files that can start over (workplan 0190): an old account that gives each file a number, and a new one that looks before it
 * removes. The real pass copies, and the real order is kept and carried out. What the writers of the real providers do is theirs to prove.
 */
import {
  asMappingId, asTenantId, confirmStartOver, fileNaturalKeyHash, orderStartOver, readStartOver, stopStartOver,
  type DiscoveryDomain, type FileFolder, type FileSource, type FileTargetWriter, type Ledger, type PlaceMade, type PlaceRemoval, type RawFileItem, type RemovalResult, type TargetPlaces,
} from '@openmig/shared';
import { runFileSync } from '../dav-sync.ts';
import { carryOutStartOver, type StartOverDeps } from '../start-over.ts';
import { readTheOldAccount } from '../what-the-old-account-holds.ts';
import { MemoryCursorStore, MemoryLedger } from './memory.ts';

export const TENANT = asTenantId('01900000-e29b-41d4-a716-446655440001');
export const MAPPING = asMappingId('01900000-e29b-41d4-a716-446655440002');
const dirOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** Books in which the rows, the places and the cursors are one, as a database is. */
class Books extends MemoryLedger {
  readonly places = new Map<string, PlaceMade>();
  readonly #cursors: MemoryCursorStore;
  constructor(cursors: MemoryCursorStore) {
    super();
    this.#cursors = cursors;
  }
  async rowsAfter(_t: unknown, _m: unknown, domain: DiscoveryDomain, after: string | undefined, most: number) {
    return [...this.rows.values()].filter((row) => row.itemType === domain && (after === undefined || row.naturalKeyHash > after)).sort((a, b) => (a.naturalKeyHash < b.naturalKeyHash ? -1 : 1)).slice(0, most);
  }
  async aboutToStartOver(...[tenantId, mappingId]: Parameters<NonNullable<Ledger['aboutToStartOver']>>) {
    await this.#cursors.startOver(tenantId, mappingId);
  }
  async forgetCopy(...[tenantId, mappingId, domain, key, was, note]: Parameters<NonNullable<Ledger['forgetCopy']>>) {
    const found = [...this.rows].find(([, row]) => row.itemType === domain && row.naturalKeyHash === key);
    if (!found || found[1].targetId !== was.targetId || found[1].targetVersion !== was.targetVersion) return false;
    await this.#cursors.set(tenantId, mappingId, note.key, { value: note.value });
    this.rows.delete(found[0]);
    return true;
  }
  async draftAgain(...[tenantId, mappingId, domains]: Parameters<NonNullable<Ledger['draftAgain']>>) {
    for (const [key, row] of this.rows) if (domains.includes(row.itemType) && row.status !== 'tombstoned') this.rows.delete(key);
    await this.#cursors.startOver(tenantId, mappingId);
  }
  async notePlaceMade(...[, , domain, made]: Parameters<NonNullable<Ledger['notePlaceMade']>>) {
    this.places.set(`${domain} ${made.targetId}`, made);
  }
  async placesMade(...[, , domain]: Parameters<NonNullable<Ledger['placesMade']>>) {
    return [...this.places].filter(([key]) => key.startsWith(`${domain} `)).map(([, made]) => made).sort((a, b) => b.depth - a.depth);
  }
  async forgetPlaceMade(...[, , domain, targetId]: Parameters<NonNullable<Ledger['forgetPlaceMade']>>) {
    this.places.delete(`${domain} ${targetId}`);
  }
}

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
    if (!options.onlyLook) {
      changes.push(path);
      there.delete(path);
    }
    return { kind: 'binned' };
  };
  const target = {
    looksBeforeItRemoves: true as const,
    ensureDirectory: async ({ path }: FileFolder) => {
      for (const [depth, at] of path.split('/').map((_, i, all) => [i, all.slice(0, i + 1).join('/')] as const)) {
        if (at === '' || folders.has(at)) continue;
        folders.add(at);
        await tell?.({ targetId: at, name: nameOf(at), depth });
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
    removePlace: async (path: string, { onlyLook }: { readonly onlyLook?: boolean } = {}): Promise<PlaceRemoval> => {
      if (!folders.has(path)) return { stays: 'gone' };
      const inIt = [...folders].filter((one) => dirOf(one) === path && one !== '');
      if ([...there.keys()].some((one) => dirOf(one) === path)) return { stays: 'not_empty' };
      if (inIt.length > 0) return { stays: 'not_empty', onlyPlaces: inIt };
      if (!onlyLook) folders.delete(path);
      return { removed: 'binned' };
    },
    placesOf: async ({ path }: { readonly path: string }) => path.split('/').map((_, i, all) => all.slice(0, i + 1).join('/')).filter((at) => folders.has(at)).map((at, depth) => ({ targetId: at, name: nameOf(at), depth })),
  } as unknown as FileTargetWriter;

  const cursors = new MemoryCursorStore();
  const ledger = new Books(cursors);
  // What the pass does before it has a place made (packages/core/src/domain-sync.ts).
  (target as unknown as TargetPlaces).tellWhatYouMake((made) => ledger.notePlaceMade(TENANT, MAPPING, 'file', made));
  const of = { cursors, tenantId: TENANT, mappingId: MAPPING };
  const passDeps = { tenantId: TENANT, mappingId: MAPPING, source, target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true };
  const ALL_DAY = () => Date.now() + 24 * 3_600_000;
  let clock = Date.parse('2027-01-02T09:00:00Z');
  const now = () => new Date((clock += 1000));
  const carryOut = (more: Partial<StartOverDeps> = {}, until = ALL_DAY()) =>
    carryOutStartOver(
      {
        ...of, ledger, beforeEverySwitch: async () => true,
        open: async (domain: DiscoveryDomain) => ({ read: (stops) => readTheOldAccount(domain, passDeps, { until: stops }), target, close: async () => undefined }),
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
