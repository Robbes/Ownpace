// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO FILES OF ONE NAME IN A GOOGLE DRIVE FOLDER BOTH ARRIVE, AND STAY (workplan 0042 T11,
 * 2026-12-31).
 *
 * They had one path, and the path is what a copy goes by. So a pass wrote the first and then
 * the second over it; the next pass found the first changed, and wrote that one back. Every
 * pass counted one file updated, and nothing said that one of the two was not there.
 *
 * Passes with the real source, on a Drive in memory. The names themselves are in
 * connectors (`names-that-are-no-path-in-a-drive.unit.test.ts`).
 */

import { describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, type FileTargetWriter, type RawFileItem, type UpsertOptions } from '@openmig/shared';
import { ADrive, FOLDER, type Kept } from '../../connectors/src/__testing__/a-drive.ts';
import { GoogleDriveSource } from '../../connectors/src/google-drive-source.ts';
import { runFileSync } from './dav-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const day = (n: number): string => `2026-08-${String(n).padStart(2, '0')}T10:00:00.000Z`;
const file = (id: string, name: string, born: number, more: Partial<Kept> = {}): Kept => ({
  id, name, createdTime: day(born), modifiedTime: day(born), content: `the bytes of ${id}`, ...more,
});

function migration(drive: ADrive) {
  const held = new Map<string, { text: string; version: number }>();
  const written: string[] = [];
  const target = {
    ensureDirectory: async (folder: { path: string }) => folder.path,
    findFileByNaturalKey: async () => undefined,
    upsertFile: async (_folder: string, { item, content }: RawFileItem, options?: UpsertOptions) => {
      const there = held.get(item.path);
      if (options?.overwrite && options.expectedTargetVersion !== `"${there?.version}"`) return { targetId: item.path, created: false, conflicted: true };
      if (!options?.overwrite && there) return { targetId: item.path, created: false, adopted: true };
      held.set(item.path, { text: new TextDecoder().decode(content), version: (there?.version ?? 0) + 1 });
      written.push(item.path);
      return { targetId: item.path, created: !there, targetVersion: `"${held.get(item.path)!.version}"` };
    },
  } as unknown as FileTargetWriter;
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const pass = async () => {
    written.length = 0;
    return runFileSync({
      tenantId: asTenantId('00420011-e29b-41d4-a716-446655440001'),
      mappingId: asMappingId('00420011-e29b-41d4-a716-446655440002'),
      source: new GoogleDriveSource(drive.transport, { baseUrl: 'https://drive.test/v3' }),
      target, ledger, cursors, concurrency: 2,
      sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true,
    });
  };
  return { held, pass, written, texts: () => Object.fromEntries([...held].sort().map(([path, { text }]) => [path, text])) };
}

describe('a Drive with two files of one name', () => {
  it('has both in the new account, and no pass writes one over the other', async () => {
    const { pass, written, texts } = migration(new ADrive(file('b', 'scan.pdf', 5), file('a', 'scan.pdf', 3)));
    expect(await pass()).toMatchObject({ created: 2, updated: 0, failed: 0 });
    const both = { 'scan.pdf': 'the bytes of a', 'scan (2).pdf': 'the bytes of b' };
    expect(texts()).toEqual(both);
    for (let again = 0; again < 3; again += 1) {
      expect(await pass()).toMatchObject({ created: 0, updated: 0, failed: 0, moves: [], deletions: [] });
      expect(written).toEqual([]);
    }
    expect(texts()).toEqual(both);
  });

  it('is put right where the passes before had only one of them, whichever that was', async () => {
    // As the version before left it: the younger one's bytes under the name.
    const drive = new ADrive(file('b', 'scan.pdf', 5));
    const { pass, written, texts } = migration(drive);
    await pass();
    expect(texts()).toEqual({ 'scan.pdf': 'the bytes of b' });
    drive.put(file('a', 'scan.pdf', 3));

    expect(await pass()).toMatchObject({ created: 1, updated: 1, failed: 0, moves: [], deletions: [] });
    expect(texts()).toEqual({ 'scan.pdf': 'the bytes of a', 'scan (2).pdf': 'the bytes of b' });
    await pass();
    expect(written).toEqual([]);
  });

  it('has both also where a copy under their name is not ours, whoever put it there', async () => {
    // As the version before could leave it, and as an account that is not empty does.
    const { held, pass, written, texts } = migration(new ADrive(file('a', 'scan.pdf', 3), file('b', 'scan.pdf', 5)));
    held.set('scan.pdf', { text: 'it cannot be told whose', version: 7 });
    await pass();
    await pass();
    const all = { 'scan.pdf': 'it cannot be told whose', 'scan (1).pdf': 'the bytes of a', 'scan (2).pdf': 'the bytes of b' };
    expect(texts()).toEqual(all);
    for (let again = 0; again < 4; again += 1) {
      expect(await pass()).toMatchObject({ created: 0, updated: 0, failed: 0, moves: [], deletions: [] });
      expect(written).toEqual([]);
    }
  });

  it('carries a change of either to the copy of that one', async () => {
    const drive = new ADrive(file('a', 'scan.pdf', 3), file('b', 'scan.pdf', 5));
    const { pass, written, texts } = migration(drive);
    await pass();
    Object.assign(drive.kept.get('b')!, { content: 'other bytes', modifiedTime: day(9) });
    await pass();
    expect(written).toEqual(['scan (2).pdf']);
    expect(texts()).toEqual({ 'scan.pdf': 'the bytes of a', 'scan (2).pdf': 'other bytes' });
  });
});

describe('a Drive with folders that a path cannot tell apart, or not hold', () => {
  it('is copied whole, and a pass knows that it saw everything', async () => {
    const map = (id: string, name: string): Kept => ({ id, name, mimeType: FOLDER, createdTime: day(1) });
    const { pass, texts } = migration(
      new ADrive(map('f1', 'Foto'), map('f2', 'Foto'), map('t', 'Tax 2024/2025'), file('a', 'sea.jpg', 1, { parents: ['f1'] }), file('b', 'wood.jpg', 2, { parents: ['f2'] }), file('c', 'return.pdf', 3, { parents: ['t'] })),
    );
    const { created, failed, unreadCollections = [] } = await pass();
    expect({ created, failed, unreadCollections }).toEqual({ created: 3, failed: 0, unreadCollections: [] });
    expect(texts()).toEqual({ 'Foto/sea.jpg': 'the bytes of a', 'Foto/wood.jpg': 'the bytes of b', 'Tax 2024-2025/return.pdf': 'the bytes of c' });
  });
});
