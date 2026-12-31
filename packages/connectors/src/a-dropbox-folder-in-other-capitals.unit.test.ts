// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A DROPBOX FOLDER WHOSE FILES SAY IT IN OTHER CAPITALS (0055 T4, 2026-12-31).
 *
 * Dropbox makes no difference between *photos* and *Photos*. What it shows as a file's path has the
 * capitals that the path was given when the file came, and only the last part is sure to be right: its
 * own people advise to make a path of the name of each part. So of a folder renamed from *photos* to
 * *Photos* every file still said *photos*. A Nextcloud does make the difference. There the files stood
 * in a folder *photos*, beside a folder *Photos* with nothing in it.
 *
 * What a pass makes of it is in core (`dropbox-in-other-capitals.unit.test.ts`).
 */
import { describe, expect, it } from 'vitest';
import { DropboxFileSource } from './dropbox-file-source.ts';
import type { DropboxEntry, DropboxTransport } from './dropbox-file-source.types.ts';

/** An entry as Dropbox names it: its own name right, and the folders in its path as they were written once. */
const entry = (tag: DropboxEntry['.tag'], shown: string, over: Partial<DropboxEntry> = {}): DropboxEntry => ({
  '.tag': tag,
  id: `id:${shown.toLowerCase()}`,
  name: shown.split('/').pop()!,
  path_display: shown,
  path_lower: shown.toLowerCase(),
  ...(tag === 'file' ? { size: 1, server_modified: '2026-08-01T10:00:00Z', content_hash: `hash of ${shown}` } : {}),
  ...over,
});

/** A Dropbox that holds these, and answers for a folder however its path is written. */
function dropbox(entries: DropboxEntry[], rootPath = '') {
  const transport: DropboxTransport = async (_url, init) => {
    const { path, recursive, include_deleted: deleted } = JSON.parse(init.body ?? '{}') as { path: string; recursive: boolean; include_deleted?: boolean };
    const at = path.toLowerCase();
    const listed = entries.filter(({ path_lower: lower = '', '.tag': tag }) => {
      if (tag === 'deleted' && !deleted) return false;
      // Asked for all that is in a folder, Dropbox names the folder itself as well.
      return recursive ? lower === at || lower.startsWith(`${at}/`) : lower.slice(0, lower.lastIndexOf('/')) === at;
    });
    return { ok: true, status: 200, json: async () => ({ entries: listed, cursor: 'c', has_more: false }), arrayBuffer: async () => new ArrayBuffer(0), text: async () => '' };
  };
  return new DropboxFileSource(transport, { apiBaseUrl: 'https://api.test/2', contentBaseUrl: 'https://content.test/2', rootPath });
}

/** Each folder a pass asks for, with the paths of its files. */
async function read(source: DropboxFileSource): Promise<Record<string, string[]>> {
  const said: Record<string, string[]> = {};
  for (const folder of await source.listFolders()) said[folder.path] = (await source.listSince(folder)).items.map(({ item }) => item.path).sort();
  return said;
}

const RENAMED = [
  entry('folder', '/Photos'),
  entry('file', '/photos/a.jpg'),
  entry('file', '/Photos/b.jpg'),
  // A folder in it says the one above it as it was, too, and its files say both.
  entry('folder', '/photos/Summer 2025'),
  entry('file', '/photos/summer 2025/beach.JPG'),
  entry('file', '/top.txt'),
];

describe('the files of a folder that was renamed in its capitals alone', () => {
  it('are in the folder as it is called now, each folder of it as well', async () => {
    expect(await read(dropbox(RENAMED))).toEqual({
      '': ['top.txt'],
      Photos: ['Photos/a.jpg', 'Photos/b.jpg'],
      'Photos/Summer 2025': ['Photos/Summer 2025/beach.JPG'],
    });
  });

  it('whatever order Dropbox names them in', async () => {
    expect(await read(dropbox([...RENAMED].reverse()))).toEqual(await read(dropbox(RENAMED)));
  });

  it('and under a folder that the migration begins at, written in any capitals', async () => {
    const team = RENAMED.map((one) => ({ ...one, path_display: `/team/Shared${one.path_display}`, path_lower: `/team/shared${one.path_lower}` }));
    const all = [entry('folder', '/Team'), entry('folder', '/team/Shared'), ...team, entry('file', '/Team/not-ours.txt')];
    expect(await read(dropbox(all, '/Team/shared'))).toEqual(await read(dropbox(RENAMED)));
  });

  it('answer the question of what a folder holds with the same paths', async () => {
    const source = dropbox(RENAMED);
    await source.listFolders();
    await source.listSince({ path: 'Photos' });
    expect(await source.listKeys({ path: 'Photos' })).toEqual(['Photos/a.jpg', 'Photos/b.jpg']);
    expect(await source.listKeys({ path: 'Photos' }), 'asked anew').toEqual(['Photos/a.jpg', 'Photos/b.jpg']);
  });
});

describe('what was deleted from it', () => {
  it('is named by the folder as it is called now, and what is gone with its folder as it is shown', async () => {
    const source = dropbox([
      ...RENAMED,
      entry('deleted', '/photos/gone.jpg'),
      entry('deleted', '/photos/summer 2025/gone too.jpg'),
      entry('deleted', '/photos/Winter'),
      entry('deleted', '/photos/Winter/snow.jpg'),
      entry('deleted', '/Elsewhere/note.txt'),
      entry('deleted', '/old.txt'),
    ]);
    await source.listFolders();
    expect([...(await source.listTrashedPaths()).paths].sort()).toEqual(
      ['Elsewhere/note.txt', 'Photos/Summer 2025/gone too.jpg', 'Photos/Winter', 'Photos/Winter/snow.jpg', 'Photos/gone.jpg', 'old.txt'].sort(),
    );
  });
});

describe('an entry that Dropbox names without the path it compares', () => {
  it('goes by the path it shows, as every one did', async () => {
    const bare = [entry('folder', '/Docs', { path_lower: undefined }), entry('folder', '/Docs/Old', { path_lower: undefined })];
    expect((await dropbox(bare).listFolders()).map(({ path }) => path)).toEqual(['', 'Docs', 'Docs/Old']);
  });
});
