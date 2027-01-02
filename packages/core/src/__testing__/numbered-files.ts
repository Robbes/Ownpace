// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN ACCOUNT WHOSE PROVIDER GIVES EACH FILE A NUMBER (ADR-0030, 0058 T25), and a migration of it into an account that keeps what it is
 * given. Three of them: Dropbox by its real reader, which answers each name that a file had with a tombstone; Google, with a bin of what was
 * thrown away; and OneDrive, which says once what left. The version of a file is the fingerprint of what it holds, as all readers
 * give it (`fileVersion`): so two files that hold the same are told apart by their number alone.
 *
 * Without `numbers` the made one is like a Nextcloud: a file is its path, and the bin says when each was thrown away. What was put in the place
 * of one leaves that one in the bin.
 *
 * The test hands over Dropbox's reader: this file is none, and loads no package that `core` does not ship with.
 */
import { asMappingId, asTenantId, fileNaturalKeyHash, type FileFolder, type FileSource, type FileTargetWriter, type RawFileItem } from '@openmig/shared';
import type { DropboxFileSource, DropboxTransport } from '@openmig/connectors';
import { applyDeletion, applyRelocation, autoApplyRelocations } from '../apply-deletion.ts';
import { runFileSync } from '../dav-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './memory.ts';

export const TENANT = asTenantId('00580025-e29b-41d4-a716-446655440001');
export const MAPPING = asMappingId('00580025-e29b-41d4-a716-446655440002');
export type Numbered = 'dropbox' | 'google' | 'onedrive';
const dirOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** What is in the old account, and what a pass and a person make of it in the new one. */
export function numberedFiles(kind: Numbered, Dropbox: typeof DropboxFileSource, { numbers = true } = {}) {
  const files = new Map<string, { path: string; text: string }>();
  /** The names that a file had, or under which it was thrown away. */
  const left = new Set<string>();
  const removed: string[] = [];
  /** What lies in the bin, by the number of each: the name that it had, and when it was thrown away. */
  const bin = new Map<string, { path: string; at: number }>();
  let moment = 0;
  const whatIsInTheBin = () => ({
    paths: [...bin.values()].map(({ path }) => path),
    thrownAwayAt: new Map([...bin.values()].sort((a, b) => a.at - b.at).map(({ path, at }) => [path, at])),
    unnameable: 0,
  });
  /** The time of a pass is up once this folder was listed, before any of its files is looked at. */
  let upAfter: string | undefined;
  let isLate = false;
  /** Folders that the old account does not open. */
  const closed = new Set<string>();
  /** Whether a listing hands over only what changed since the last one, and names the rest (OneDrive, where its drive does not say where it begins). */
  const how = { onlyWhatChanged: false };
  const handedOver = new Map<string, string>();
  /** What a reader says of a document besides: the names that it would have in another format, and its own id (0042 T10). */
  const about = new Map<string, { readonly formerPaths: readonly string[]; readonly sourceIdentity: string }>();
  const isNews = (id: string, { path, text }: { path: string; text: string }): boolean => {
    const now = `${path} ${text}`;
    const isSo = !how.onlyWhatChanged || handedOver.get(id) !== now;
    handedOver.set(id, now);
    return isSo;
  };
  /** What somebody does there right after the pass listed a folder, once. */
  const meanwhile = new Map<string, () => void>();
  const wasListed = (folder: string): void => {
    const act = meanwhile.get(folder);
    meanwhile.delete(folder);
    act?.();
  };
  const live = (): string[] => [...files.values()].map(({ path }) => path);
  const folders = (): string[] => {
    const all = new Set<string>();
    for (const path of live()) for (let at = dirOf(path); at !== ''; at = dirOf(at)) all.add(at);
    return [...all].sort();
  };
  const isGone = (path: string): boolean => !live().includes(path);

  const transport: DropboxTransport = async (url, init) => {
    const say = (body: unknown, bytes = '') => ({ ok: true, status: 200, json: async () => body, arrayBuffer: async () => new TextEncoder().encode(bytes).buffer as ArrayBuffer, text: async () => '' });
    if (url.includes('/files/download')) return say({}, files.get((JSON.parse(init.headers['Dropbox-API-Arg']!) as { path: string }).path)!.text);
    const { path = '', recursive, include_deleted: withTombstones } = JSON.parse(init.body ?? '{}') as { path?: string; recursive?: boolean; include_deleted?: boolean };
    const at = path.replace(/^\//, '');
    if (recursive !== true && closed.has(at)) return { ...say({}), ok: false, status: 403, text: async () => 'no access' };
    if (recursive !== true && at === upAfter) isLate = true;
    const isHere = (one: string): boolean => recursive === true || dirOf(one) === at;
    const named = (one: string) => ({ name: nameOf(one), path_display: `/${one}`, path_lower: `/${one}`.toLowerCase() });
    return say({
      entries: [
        ...folders().filter(isHere).map((one) => ({ '.tag': 'folder', id: `id:folder ${one}`, ...named(one) })),
        ...[...files]
          .filter(([, file]) => isHere(file.path))
          .map(([id, { path: one, text }]) => ({ '.tag': 'file', id, ...named(one), size: text.length, content_hash: `h:${text}`, server_modified: '2026-11-01T00:00:00Z' })),
        ...(withTombstones ? [...left].filter(isGone).map((one) => ({ '.tag': 'deleted', ...named(one) })) : []),
      ],
      cursor: 'c',
      has_more: false,
    });
  };
  const made = {
    ...(numbers ? { refStaysWithFile: true } : {}),
    ...(kind === 'onedrive' ? { saysOnceWhatLeft: true } : {}),
    listFolders: async () => ['', ...folders()].map((path) => ({ path })),
    listSince: async (folder: FileFolder) => {
      if (closed.has(folder.path)) throw new Error('403 no access');
      return {
        items: [...files]
          .filter(([id, file]) => dirOf(file.path) === folder.path && isNews(id, file))
          .map(([id, { path, text }]) => ({ item: { path, name: nameOf(path), isDirectory: false, size: text.length, contentHash: `h:${text}`, etag: `hash:h:${text}`, modifiedAt: '2026-11-01T00:00:00Z', sourceRef: numbers ? id : path, ...about.get(id) } })),
        nextCursor: { value: 'c' },
        ...(kind === 'onedrive' && folder.path === '' ? { removed: removed.splice(0) } : {}),
      };
    },
    listKeys: async (folder: FileFolder) => {
      if (folder.path === upAfter) isLate = true;
      return live().filter((path) => dirOf(path) === folder.path);
    },
    ...(kind === 'google' ? { listTrashedPaths: async () => (numbers ? { paths: [...left].filter(isGone), unnameable: 0 } : whatIsInTheBin()) } : {}),
    fetch: async (item: RawFileItem['item']) => ({ item, content: new TextEncoder().encode([...files].find(([id, { path }]) => (numbers ? id === item.sourceRef : path === item.path))![1].text) }),
  } as unknown as FileSource;
  const source = (): FileSource => {
    const itself = kind === 'dropbox' ? new Dropbox(transport, { apiBaseUrl: 'https://api.test/2', contentBaseUrl: 'https://content.test/2' }) : made;
    if (meanwhile.size === 0) return itself;
    const listSince = itself.listSince.bind(itself);
    return Object.assign(itself, { listSince: (folder: FileFolder) => listSince(folder).finally(() => wasListed(folder.path)) });
  };

  /** What the new account holds, by its name there, and the names that it takes nothing under. */
  const holds = new Map<string, string>();
  const refuses = new Set<string>();
  const target = {
    ensureDirectory: async () => '',
    findFileByNaturalKey: async () => undefined,
    hasItem: async (id: string) => holds.has(id),
    removeItem: async (id: string) => (holds.delete(id) ? { kind: 'deleted' } : {}),
    upsertFile: async (_folder: string, { item: { path }, content }: RawFileItem, options?: { overwrite?: boolean }) => {
      if (refuses.has(path)) throw new Error('PUT failed with status 403');
      if (!options?.overwrite && holds.has(path)) return { targetId: path, created: false, adopted: true };
      holds.set(path, new TextDecoder().decode(content));
      return options?.overwrite ? { targetId: path, created: false, updated: true } : { targetId: path, created: true };
    },
  } as unknown as FileTargetWriter;
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const deps = { tenantId: TENANT, mappingId: MAPPING, domain: 'file', ledger, target, stillTheAuthority: async () => true } as const;
  const named = async (key: string | undefined): Promise<string> => (key === undefined ? '?' : ((await ledger.find(TENANT, MAPPING, 'file', key))?.naturalKey ?? '?'));
  const pass = (more: object = {}) => runFileSync({ tenantId: TENANT, mappingId: MAPPING, source: source(), target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true, ...more });
  const passes = async (many: number): Promise<void> => {
    for (let n = 0; n < many; n += 1) await pass();
  };
  return {
    ledger,
    cursors,
    holds,
    refuses,
    closed,
    how,
    about,
    meanwhile,
    pass,
    passes,
    put(id: string, path: string, text: string): void {
      files.set(id, { path, text });
      bin.delete(id);
    },
    edit: (id: string, text: string): void => void (files.get(id)!.text = text),
    move(id: string, path: string): void {
      if (kind === 'dropbox') left.add(files.get(id)!.path);
      files.get(id)!.path = path;
    },
    throwAway(id: string): void {
      left.add(files.get(id)!.path);
      bin.set(id, { path: files.get(id)!.path, at: (moment += 1) });
      removed.push(id);
      files.delete(id);
    },
    emptyTheBin: (): void => bin.clear(),
    /** A pass whose time is up right after it listed this folder: what is in it is known by name, and no file there was looked at. */
    async passCutOffIn(folder: string): Promise<void> {
      upAfter = folder;
      isLate = false;
      const { deadlinePause } = await pass({ deadline: 1000, now: () => (isLate ? 2000 : 0) });
      upAfter = undefined;
      isLate = false;
      if (deadlinePause === undefined) throw new Error('the pass was not cut off');
    },
    /** What is told on *Moved in the old account*, and on *Deleted in the old account* where it is offered or counted. */
    moved: async () =>
      (await Promise.all((await ledger.listMoves(TENANT, MAPPING, 'file')).filter((one) => one.acknowledgedAt === undefined).map(async (one) => `${await named(one.naturalKeyHash)} to ${await named(one.toNaturalKeyHash)}`))).sort(),
    deleted: async () =>
      (await Promise.all((await ledger.listDeletions(TENANT, MAPPING, 'file')).filter((one) => one.confirmed && one.acknowledgedAt === undefined).map((one) => named(one.naturalKeyHash)))).sort(),
    /** The words that stand on each of those: what the old account said, or that the file was missed. */
    evidenceOf: async (path: string) => (await ledger.listDeletions(TENANT, MAPPING, 'file')).find((one) => one.naturalKeyHash === fileNaturalKeyHash(path))?.evidence,
    removeTheOldCopyOf: (path: string) => applyRelocation({ ...deps }, fileNaturalKeyHash(path)),
    deleteItHereToo: (path: string) => applyDeletion({ ...deps }, fileNaturalKeyHash(path)),
    /** What is removed with nobody looking, where somebody chose that (ADR-0031). */
    unattended: () => autoApplyRelocations({ ...deps, autoApplyRelocations: true }, new Date(Date.now() + 1000).toISOString()),
  };
}

/** Enough others, or what moves is taken for something that went wrong (ADR-0024, gate 6). */
export function withOthers(files: ReturnType<typeof numberedFiles>): ReturnType<typeof numberedFiles> {
  for (let n = 0; n < 30; n += 1) files.put(`id:other ${n}`, `others/${n}.txt`, `other ${n}`);
  return files;
}
