// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A DROPBOX FILE THAT ONLY MOVED IS TOLD AS MOVED, AND NOT AS DELETED TOO (0055 T5, 2026-12-31).
 *
 * To a rename Dropbox answers with a tombstone at the old path, and the read of the bin lists those. So each
 * file that somebody renamed or moved stood on *Moved in the old account*, and on *Deleted in the old account*
 * as well, as one that was found in the bin. Nobody had thrown it away.
 *
 * It is on *Moved* alone now, and since 2027-01-01 that holds for each of them: it is known by the number that Dropbox
 * gave it, and no more by its bytes alone (ADR-0030). Over the real reader and the real pass.
 *
 * And a tombstone counts once the pass before has missed the file too. One that is moved while a pass runs, into a folder that was
 * listed by then, is nowhere in that pass, and its tombstone is there: its only copy was offered for removal until the next one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, DELETION_CONFIRMATIONS, fileNaturalKeyHash, type FileFolder, type FileSource, type FileTargetWriter, type RawFileItem } from '@openmig/shared';
import { DropboxFileSource, type DropboxTransport } from '@openmig/connectors';
import { applyDeletion, applyRelocation } from './apply-deletion.ts';
import { runFileSync } from './dav-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('00550005-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('00550005-e29b-41d4-a716-446655440002');

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** The same files under their paths, which is all that is known of them, and with no bin. Or by what they hold, as an export gives them. */
function withoutNumbers(real: DropboxFileSource, by: 'path' | 'contentHash'): FileSource {
  return {
    listFolders: () => real.listFolders(),
    listKeys: (folder: FileFolder) => real.listKeys(folder),
    listSince: async (folder: FileFolder) => {
      const { items, nextCursor } = await real.listSince(folder);
      return { items: items.map((raw) => ({ ...raw, item: { ...raw.item, sourceRef: raw.item[by]!, theNumber: raw.item.sourceRef } })), nextCursor };
    },
    fetch: (item: RawFileItem['item'] & { theNumber?: string }) => real.fetch({ ...item, sourceRef: item.theNumber! }),
  } as unknown as FileSource;
}

/**
 * A Dropbox with one folder of files, and a migration of it into an account that keeps what it is given. Without numbers it is
 * like a provider that gives a file another handle with each name, as WebDAV does.
 */
function migration({ numbers = true, by = 'path' as 'path' | 'contentHash' } = {}) {
  const files = new Map<string, { name: string; text: string }>();
  const left = new Set<string>();
  const isPaper = (name: string) => name.endsWith('.paper');
  let exports = 0;
  const transport: DropboxTransport = async (url, init) => {
    const say = (body: unknown, bytes = '') => ({ ok: true, status: 200, json: async () => body, arrayBuffer: async () => new TextEncoder().encode(bytes).buffer as ArrayBuffer, text: async () => '' });
    if (url.includes('/files/download')) return say({}, files.get((JSON.parse(init.headers['Dropbox-API-Arg']!) as { path: string }).path)!.text);
    // Bytes that differ on every export: nothing promises they will not.
    if (url.includes('/files/export')) return say({}, `export ${(exports += 1)}`);
    const { include_deleted: withTombstones } = JSON.parse(init.body ?? '{}') as { include_deleted?: boolean };
    const live = [...files].map(([id, { name, text }]) => ({
      '.tag': 'file', id, name, path_display: `/${name}`, path_lower: `/${name}`.toLowerCase(), size: text.length, content_hash: `h:${text}`, server_modified: `2026-11-01T00:00:0${text.length % 10}Z`,
      ...(isPaper(name) ? { is_downloadable: false, export_info: { export_as: 'markdown', export_options: ['markdown', 'html'] } } : {}),
    }));
    const gone = withTombstones ? [...left].filter((name) => ![...files.values()].some((one) => one.name === name)).map((name) => ({ '.tag': 'deleted', name, path_display: `/${name}`, path_lower: `/${name}`.toLowerCase() })) : [];
    return say({ entries: [...live, ...gone], cursor: 'c', has_more: false });
  };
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
  const source = (): FileSource => {
    const real = new DropboxFileSource(transport, { apiBaseUrl: 'https://api.test/2', contentBaseUrl: 'https://content.test/2', nativeFilePolicies: { paper: 'markdown' } });
    return numbers ? real : withoutNumbers(real, by);
  };
  const pass = () => runFileSync({ tenantId: TENANT, mappingId: MAPPING, source: source(), target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true });
  const nameOf = async (key: string | undefined) => (key === undefined ? '?' : ((await ledger.find(TENANT, MAPPING, 'file', key))?.naturalKey ?? '?'));
  const deps = { tenantId: TENANT, mappingId: MAPPING, domain: 'file', ledger, target, stillTheAuthority: async () => true } as const;
  return {
    ledger, holds, refuses, pass, nameOf,
    passes: async (many: number) => {
      for (let n = 0; n < many; n += 1) await pass();
    },
    put: (id: string, name: string, text: string) => files.set(id, { name, text }),
    rename(id: string, name: string): void {
      left.add(files.get(id)!.name);
      files.set(id, { ...files.get(id)!, name });
    },
    throwAway(id: string): void {
      left.add(files.get(id)!.name);
      files.delete(id);
    },
    moved: async () => Promise.all((await ledger.listMoves(TENANT, MAPPING, 'file')).filter((move) => move.acknowledgedAt === undefined).map(async (move) => `${await nameOf(move.naturalKeyHash)} to ${await nameOf(move.toNaturalKeyHash)}`)),
    deleted: async () => Promise.all((await ledger.listDeletions(TENANT, MAPPING, 'file')).filter((gone) => gone.acknowledgedAt === undefined).map(async (gone) => `${await nameOf(gone.naturalKeyHash)}, ${gone.evidence}`)),
    removeTheOldCopyOf: async (name: string) => applyRelocation({ ...deps }, fileNaturalKeyHash(name)),
    deleteItHereToo: async (name: string) => applyDeletion({ ...deps }, fileNaturalKeyHash(name)),
  };
}

async function copied(...names: string[]) {
  return begun(migration(), ...names);
}
async function begun(m: ReturnType<typeof migration>, ...names: string[]) {
  names.forEach((name) => m.put(`id:${name}`, name, `text of ${name}`));
  await m.pass();
  return m;
}

describe('a file that was renamed in Dropbox', () => {
  it('is told as moved, and nowhere as deleted: in the pass that sees it, and after it', async () => {
    const m = await copied('report.pdf', 'other.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    for (let i = 0; i < 4; i += 1) {
      expect((await m.pass()).deletions, `pass ${i + 1}`).toEqual([]);
      expect([await m.moved(), await m.deleted()]).toEqual([['report.pdf to summary.pdf'], []]);
    }
    expect(await m.removeTheOldCopyOf('report.pdf')).toMatchObject({ ok: true });
    await m.pass();
    expect([await m.moved(), await m.deleted(), [...m.holds.keys()].sort()]).toEqual([[], [], ['other.pdf', 'summary.pdf']]);
  });

  it('is asked about once: whoever keeps the old copy is not asked whether it may be deleted', async () => {
    const m = await copied('report.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    await m.ledger.resolveMove(TENANT, MAPPING, fileNaturalKeyHash('report.pdf'), 'keep');
    await m.pass();
    expect([await m.moved(), await m.deleted()]).toEqual([[], []]);
    // Nor when the two copies are not the same any more: the answer was about the old one.
    m.put('id:report.pdf', 'summary.pdf', 'other words');
    await m.pass();
    expect([await m.moved(), await m.deleted()]).toEqual([[], []]);
  });

  it('is told as deleted too once it is thrown away: each copy, for the file is nowhere', async () => {
    const m = await copied('report.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    m.throwAway('id:report.pdf');
    await m.passes(2);
    expect((await m.deleted()).sort()).toEqual(['report.pdf, trashed', 'summary.pdf, trashed']);
  });

  it('a Paper document, whose bytes are others in each export, by its own id', async () => {
    const m = await copied('Notes.paper');
    m.rename('id:Notes.paper', 'Minutes.paper');
    for (let i = 0; i < 2; i += 1) expect((await m.pass()).deletions).toEqual([]);
    expect([await m.moved(), await m.deleted()]).toEqual([['Notes.paper.md to Minutes.paper.md'], []]);
  });
});

describe('a file that was given a name under which its owner has a file of their own in the new account', () => {
  // Until 2027-01-01 the copy under its old name was offered as one that was found in the bin. Nobody can say whether
  // the other one holds the same, and where it does not, that copy is the only one there is.
  it.each([
    ['another one', 'a budget of their own'],
    ['the same one, as it happens', 'text of budget.xlsx'],
  ])('cannot lose the copy under its old name here, as long as it is there: %s', async (_which, theirs) => {
    const m = await copied('budget.xlsx');
    m.holds.set('Budget 2027.xlsx', theirs);
    m.rename('id:budget.xlsx', 'Budget 2027.xlsx');
    for (let i = 0; i < 3; i += 1) {
      await m.pass();
      // It is there, so it is not missed. That its new name is taken, its own list says.
      expect([await m.moved(), await m.deleted()], `pass ${i + 1}`).toEqual([[], []]);
      for (const press of [m.deleteItHereToo, m.removeTheOldCopyOf]) expect(await press('budget.xlsx')).toMatchObject({ ok: false });
    }
    expect(Object.fromEntries(m.holds)).toEqual({ 'budget.xlsx': 'text of budget.xlsx', 'Budget 2027.xlsx': theirs });
  });

  it('and once it is gone its copy can go, and their own one stays', async () => {
    const m = await copied('budget.xlsx');
    m.holds.set('Budget 2027.xlsx', 'a budget of their own');
    m.rename('id:budget.xlsx', 'Budget 2027.xlsx');
    await m.pass();
    m.throwAway('id:budget.xlsx');
    await m.passes(2);
    expect(await m.deleted()).toContain('budget.xlsx, trashed');
    expect(await m.deleteItHereToo('budget.xlsx')).toMatchObject({ ok: true });
    expect(await m.deleteItHereToo('Budget 2027.xlsx')).toMatchObject({ ok: false });
    expect(Object.fromEntries(m.holds)).toEqual({ 'Budget 2027.xlsx': 'a budget of their own' });
  });
});

describe('a file whose first try under its new name failed', () => {
  async function waits(m: Awaited<ReturnType<typeof copied>>) {
    m.refuses.add('summary.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    for (let i = 0; i < DELETION_CONFIRMATIONS; i += 1) await m.pass();
    return m;
  }
  const atLast = async (m: Awaited<ReturnType<typeof copied>>) => {
    m.refuses.clear();
    await m.pass();
    return [await m.moved(), await m.deleted()];
  };

  it('is not missed meanwhile, for its number is there, and it is told as moved once it has its copy', async () => {
    const m = await waits(await copied('report.pdf'));
    expect([await m.moved(), await m.deleted()]).toEqual([[], []]);
    expect(await atLast(m)).toEqual([['report.pdf to summary.pdf'], []]);
  });

  it('nor is it told as the file with the same words that comes meanwhile', async () => {
    const m = await waits(await copied('report.pdf'));
    m.put('id:another', 'another.pdf', 'text of report.pdf');
    for (let i = 0; i < DELETION_CONFIRMATIONS; i += 1) await m.pass();
    expect([await m.moved(), await m.deleted()]).toEqual([[], []]);
    expect(await atLast(m)).toEqual([['report.pdf to summary.pdf'], []]);
  });

  it('what a version before had counted goes, and what its owner answered to that stays', async () => {
    for (const answered of [false, true]) {
      const m = await copied('report.pdf');
      for (let i = 0; i < DELETION_CONFIRMATIONS; i += 1) await m.ledger.recordAbsent(TENANT, MAPPING, 'file', fileNaturalKeyHash('report.pdf'));
      expect(await m.deleted(), 'or this says nothing').toEqual(['report.pdf, inferred']);
      if (answered) await m.ledger.resolveDeletion(TENANT, MAPPING, fileNaturalKeyHash('report.pdf'), 'keep');
      await waits(m);
      expect([await m.moved(), await m.deleted()]).toEqual([[], []]);
      // Whoever kept the old copy already is not asked about it once more.
      expect(await atLast(m)).toEqual([answered ? [] : ['report.pdf to summary.pdf'], []]);
      expect((await m.ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash('report.pdf')))?.deletionAcknowledgedAt !== undefined).toBe(answered);
    }
  });

  it('where a provider gives no number it is missed, and told as moved and as missing no more once it has its copy', async () => {
    const m = await waits(await begun(migration({ numbers: false }), 'report.pdf'));
    expect(await m.deleted()).toEqual(['report.pdf, inferred']);
    expect(await atLast(m)).toEqual([['report.pdf to summary.pdf'], []]);
  });
});

describe('a file that was thrown away', () => {
  it('nor does it take back what the bin said of a file, when another one with the same words comes', async () => {
    const m = await copied('report.pdf');
    m.throwAway('id:report.pdf');
    await m.passes(2);
    expect(await m.deleted()).toEqual(['report.pdf, trashed']);
    m.put('id:another', 'another.pdf', 'text of report.pdf');
    await m.pass();
    expect(await m.deleted()).toEqual(['report.pdf, trashed']);
  });
});

describe('the mark of a version before, which told it on both', () => {
  async function toldTwice() {
    const m = await copied('report.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    await m.ledger.recordTrashedDeletion(TENANT, MAPPING, 'file', fileNaturalKeyHash('report.pdf'));
    expect(await m.deleted(), 'or this says nothing').toEqual(['report.pdf, trashed']);
    return m;
  }

  it('goes with the next pass, and the move stays', async () => {
    const m = await toldTwice();
    await m.pass();
    expect([await m.moved(), await m.deleted()]).toEqual([['report.pdf to summary.pdf'], []]);
  });

  it('and so does a count of the passes that missed it', async () => {
    const m = await copied('report.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    for (let i = 0; i < DELETION_CONFIRMATIONS; i += 1) await m.ledger.recordAbsent(TENANT, MAPPING, 'file', fileNaturalKeyHash('report.pdf'));
    expect(await m.deleted(), 'or this says nothing').toEqual(['report.pdf, inferred']);
    await m.pass();
    expect([await m.moved(), await m.deleted()]).toEqual([['report.pdf to summary.pdf'], []]);
  });

  it('stays where its owner had answered it', async () => {
    const m = await toldTwice();
    await m.ledger.resolveDeletion(TENANT, MAPPING, fileNaturalKeyHash('report.pdf'), 'keep');
    await m.pass();
    expect((await m.ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash('report.pdf')))?.deletionAcknowledgedAt).toBeDefined();
  });
});

describe('by its number a file is known whatever its bytes say, and its old copy can go', () => {
  // Among enough others, or two of three that moved look like something that went wrong (ADR-0024, gate 6).
  const OTHERS = Array.from({ length: 20 }, (_, n) => `other ${n}.pdf`);
  const left = (m: Awaited<ReturnType<typeof copied>>) => Object.fromEntries([...m.holds].filter(([name]) => !OTHERS.includes(name)));

  it('when it changed with its name', async () => {
    const m = await copied('report.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    m.put('id:report.pdf', 'summary.pdf', 'other words');
    await m.pass();
    expect([await m.moved(), await m.deleted()]).toEqual([['report.pdf to summary.pdf'], []]);
    expect(await m.removeTheOldCopyOf('report.pdf')).toMatchObject({ ok: true });
    expect(left(m)).toEqual({ 'summary.pdf': 'other words' });
  });

  it('when it changed after it, and the two copies are not the same any more', async () => {
    const m = await copied('report.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    m.put('id:report.pdf', 'summary.pdf', 'other words');
    await m.pass();
    expect([await m.moved(), await m.deleted()]).toEqual([['report.pdf to summary.pdf'], []]);
    expect(await m.removeTheOldCopyOf('report.pdf')).toMatchObject({ ok: true });
    expect(left(m)).toEqual({ 'summary.pdf': 'other words' });
  });

  it('when it was renamed twice: each name that it had went to the one that it has', async () => {
    const m = await copied('report.pdf', ...OTHERS);
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    m.rename('id:report.pdf', 'final.pdf');
    await m.pass();
    expect([(await m.moved()).sort(), await m.deleted()]).toEqual([['report.pdf to final.pdf', 'summary.pdf to final.pdf'], []]);
    for (const name of ['report.pdf', 'summary.pdf']) expect(await m.removeTheOldCopyOf(name)).toMatchObject({ ok: true });
    expect(left(m)).toEqual({ 'final.pdf': 'text of report.pdf' });
  });

  it('when it was renamed twice and changed in between', async () => {
    const m = await copied('report.pdf', ...OTHERS);
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    m.put('id:report.pdf', 'summary.pdf', 'other words');
    await m.pass();
    m.rename('id:report.pdf', 'final.pdf');
    m.put('id:report.pdf', 'final.pdf', 'text of report.pdf');
    await m.pass();
    expect([(await m.moved()).sort(), await m.deleted()]).toEqual([['report.pdf to final.pdf', 'summary.pdf to final.pdf'], []]);
    for (const name of ['report.pdf', 'summary.pdf']) expect(await m.removeTheOldCopyOf(name)).toMatchObject({ ok: true });
    expect(left(m)).toEqual({ 'final.pdf': 'text of report.pdf' });
  });

  it('when another file with the same words was thrown away in the same pass: that one is told as deleted, and this one as moved', async () => {
    const m = await begun(migration(), ...OTHERS);
    m.put('id:a', 'a.pdf', 'the same words');
    m.put('id:b', 'b.pdf', 'the same words');
    await m.pass();
    m.throwAway('id:a');
    m.rename('id:b', 'c.pdf');
    for (let i = 0; i < 3; i += 1) await m.pass();
    expect([await m.moved(), await m.deleted()]).toEqual([['b.pdf to c.pdf'], ['a.pdf, trashed']]);
    expect(await m.removeTheOldCopyOf('b.pdf')).toMatchObject({ ok: true });
    expect(await m.deleteItHereToo('a.pdf')).toMatchObject({ ok: true });
    expect(left(m)).toEqual({ 'c.pdf': 'the same words' });
  });

  it('when its new name got a copy in a pass that could not tell what was gone', async () => {
    const m = await copied('report.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    // As a version before left it, whose pass had seen the new name and not yet the old one's absence.
    await m.ledger.clearMove(TENANT, MAPPING, 'file', fileNaturalKeyHash('report.pdf'));
    await m.pass();
    expect([await m.moved(), await m.deleted()]).toEqual([['report.pdf to summary.pdf'], []]);
  });

  it('also where nobody has a fingerprint of the two copies, as of large ones from before 0058 T24', async () => {
    const m = await copied('report.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    for (const [key, row] of m.ledger.rows) m.ledger.rows.set(key, { ...row, contentHash: '' });
    expect(await m.removeTheOldCopyOf('report.pdf'), 'or this says nothing').toMatchObject({ ok: false });
    await m.pass();
    expect(await m.removeTheOldCopyOf('report.pdf')).toMatchObject({ ok: true });
  });

  it('and one that is nowhere any more is known by its bytes as before: thrown away, and put back from a copy', async () => {
    const m = await copied('report.pdf');
    m.throwAway('id:report.pdf');
    m.put('id:put back', 'report (1).pdf', 'text of report.pdf');
    await m.pass();
    expect(await m.moved()).toEqual(['report.pdf to report (1).pdf']);
  });

  it('and it is put down once, and not by every pass again', async () => {
    const m = await copied('report.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    m.put('id:report.pdf', 'summary.pdf', 'other words');
    const put = vi.spyOn(m.ledger, 'recordMove');
    for (let i = 0; i < 3; i += 1) await m.pass();
    expect([await m.moved(), put.mock.calls.length]).toEqual([['report.pdf to summary.pdf'], 1]);
  });

  it('but a handle that says what a file holds is no number: two that hold the same are two', async () => {
    const m = migration({ numbers: false, by: 'contentHash' });
    m.put('id:a', 'a.pdf', 'the same words');
    m.put('id:b', 'b.pdf', 'the same words');
    await m.pass();
    m.throwAway('id:a');
    for (let i = 0; i < DELETION_CONFIRMATIONS; i += 1) await m.pass();
    expect([await m.moved(), await m.deleted()]).toEqual([[], ['a.pdf, inferred']]);
  });

  it('and a copy that holds the same words but is of another file does not vouch for it', async () => {
    const m = await copied('report.pdf', ...OTHERS);
    m.rename('id:report.pdf', 'summary.pdf');
    m.put('id:twin', 'twin.pdf', 'text of report.pdf');
    await m.pass();
    expect(await m.moved()).toEqual(['report.pdf to summary.pdf']);
    // Somebody takes the new copy away in the new account. The twin's is there still, and is not its copy.
    m.holds.delete('summary.pdf');
    expect(await m.removeTheOldCopyOf('report.pdf')).toMatchObject({ ok: false, code: 'relocation_unconfirmed' });
  });

  it('and not while the new name has no copy: that old copy is the only one', async () => {
    const m = await copied('report.pdf');
    m.refuses.add('summary.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    expect((await m.deleted()).filter((one) => one.endsWith('trashed'))).toEqual([]);
    m.refuses.clear();
    await m.pass();
    expect([await m.moved(), await m.deleted()]).toEqual([['report.pdf to summary.pdf'], []]);
  });
});
