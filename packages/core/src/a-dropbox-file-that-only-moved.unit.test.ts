// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A DROPBOX FILE THAT ONLY MOVED IS TOLD AS MOVED, AND NOT AS DELETED TOO (0055 T5, 2026-12-31).
 *
 * To a rename Dropbox answers with a tombstone at the old path, and the read of the bin lists those. So each
 * file that somebody renamed or moved stood on *Moved in the old account*, and on *Deleted in the old account*
 * as well, as one that was found in the bin. Nobody had thrown it away.
 *
 * It is on *Moved* alone now, as long as the move can be carried out from there. Where it cannot, *Deleted* is
 * the one place where the old copy can go, and it is there as before. Over the real reader and the real pass.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, DELETION_CONFIRMATIONS, fileNaturalKeyHash, type FileTargetWriter, type RawFileItem } from '@openmig/shared';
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

/** A Dropbox with one folder of files, and a migration of it into an account that keeps what it is given. */
function migration() {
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
  const source = () => new DropboxFileSource(transport, { apiBaseUrl: 'https://api.test/2', contentBaseUrl: 'https://content.test/2', nativeFilePolicies: { paper: 'markdown' } });
  const pass = () => runFileSync({ tenantId: TENANT, mappingId: MAPPING, source: source(), target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true });
  const nameOf = async (key: string | undefined) => (key === undefined ? '?' : ((await ledger.find(TENANT, MAPPING, 'file', key))?.naturalKey ?? '?'));
  const deps = { tenantId: TENANT, mappingId: MAPPING, domain: 'file', ledger, target, stillTheAuthority: async () => true } as const;
  return {
    ledger, holds, refuses, pass, nameOf,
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
  const m = migration();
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
    await m.pass();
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
      // It is not seen under its old name any more, and that is all that is said of it, as at every other provider.
      expect([await m.moved(), await m.deleted()], `pass ${i + 1}`).toEqual([[], ['budget.xlsx, inferred']]);
      expect(await m.deleteItHereToo('budget.xlsx')).toMatchObject({ ok: false });
    }
    expect(Object.fromEntries(m.holds)).toEqual({ 'budget.xlsx': 'text of budget.xlsx', 'Budget 2027.xlsx': theirs });
  });

  it('and once it is gone its copy can go, and their own one stays', async () => {
    const m = await copied('budget.xlsx');
    m.holds.set('Budget 2027.xlsx', 'a budget of their own');
    m.rename('id:budget.xlsx', 'Budget 2027.xlsx');
    await m.pass();
    m.throwAway('id:budget.xlsx');
    await m.pass();
    expect(await m.deleted()).toContain('budget.xlsx, trashed');
    expect(await m.deleteItHereToo('budget.xlsx')).toMatchObject({ ok: true });
    expect(await m.deleteItHereToo('Budget 2027.xlsx')).toMatchObject({ ok: false });
    expect(Object.fromEntries(m.holds)).toEqual({ 'Budget 2027.xlsx': 'a budget of their own' });
  });
});

describe('a file whose move was seen late, since its first try under the new name failed', () => {
  async function seenLate(between: (m: Awaited<ReturnType<typeof copied>>) => Promise<unknown> = async () => undefined) {
    const m = await copied('report.pdf');
    m.refuses.add('summary.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    for (let i = 0; i < DELETION_CONFIRMATIONS; i += 1) await m.pass();
    expect(await m.deleted(), 'or this says nothing').toEqual(['report.pdf, inferred']);
    await between(m);
    m.refuses.clear();
    await m.pass();
    return m;
  }

  it('is told as moved then, and as missing no more', async () => {
    const m = await seenLate();
    expect([await m.moved(), await m.deleted()]).toEqual([['report.pdf to summary.pdf'], []]);
  });

  it('and what its owner had answered about it stays', async () => {
    const m = await seenLate((it) => it.ledger.resolveDeletion(TENANT, MAPPING, fileNaturalKeyHash('report.pdf'), 'keep'));
    expect((await m.ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash('report.pdf')))?.deletionAcknowledgedAt).toBeDefined();
  });

  it('nor does it take back what the bin said of a file, when another one with the same words comes', async () => {
    const m = await copied('report.pdf');
    m.throwAway('id:report.pdf');
    await m.pass();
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

describe('where the old copy cannot go as one that moved, it is told as deleted as before', () => {
  it('when the file changed with its name', async () => {
    const m = await copied('report.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    m.put('id:report.pdf', 'summary.pdf', 'other words');
    await m.pass();
    expect([await m.moved(), await m.deleted()]).toEqual([[], ['report.pdf, trashed']]);
    expect(await m.deleteItHereToo('report.pdf')).toMatchObject({ ok: true });
    expect([...m.holds]).toEqual([['summary.pdf', 'other words']]);
  });

  it('when it changed after it, and the two copies are not the same any more', async () => {
    const m = await copied('report.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    m.put('id:report.pdf', 'summary.pdf', 'other words');
    await m.pass();
    expect(await m.removeTheOldCopyOf('report.pdf'), 'or this says nothing').toMatchObject({ ok: false });
    expect(await m.deleted()).toEqual(['report.pdf, trashed']);
  });

  it('when it was renamed twice: with three copies of the same words, which one moved is a guess', async () => {
    // Among enough others, or two of three that moved look like something that went wrong (ADR-0024, gate 6).
    const others = Array.from({ length: 20 }, (_, n) => `other ${n}.pdf`);
    const m = await copied('report.pdf', ...others);
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    m.rename('id:report.pdf', 'final.pdf');
    await m.pass();
    expect(await m.removeTheOldCopyOf('summary.pdf'), 'or this says nothing').toMatchObject({ ok: false, reason: expect.stringContaining('which one moved is a guess') });
    expect((await m.deleted()).sort()).toEqual(['report.pdf, trashed', 'summary.pdf, trashed']);
    for (const name of ['report.pdf', 'summary.pdf']) expect(await m.deleteItHereToo(name)).toMatchObject({ ok: true });
    expect([...m.holds.keys()].filter((name) => !others.includes(name))).toEqual(['final.pdf']);
  });

  it('when the copy that it went to was changed since, though it has a third name with the first words', async () => {
    const m = await copied('report.pdf');
    m.rename('id:report.pdf', 'summary.pdf');
    await m.pass();
    m.put('id:report.pdf', 'summary.pdf', 'other words');
    await m.pass();
    m.rename('id:report.pdf', 'final.pdf');
    m.put('id:report.pdf', 'final.pdf', 'text of report.pdf');
    await m.pass();
    // The first name went to the second, whose copy has other words now.
    expect(await m.removeTheOldCopyOf('report.pdf'), 'or this says nothing').toMatchObject({ ok: false });
    expect(await m.deleted()).toContain('report.pdf, trashed');
  });

  it('when another file with the same words had the new copy put to its name', async () => {
    const m = migration();
    m.put('id:a', 'a.pdf', 'the same words');
    m.put('id:b', 'b.pdf', 'the same words');
    await m.pass();
    m.throwAway('id:a');
    m.rename('id:b', 'c.pdf');
    for (let i = 0; i < 3; i += 1) await m.pass();
    // Whichever of the two is told as moved, each old copy is somewhere with a button of its own.
    const told = [...(await m.moved()).map((one) => one.split(' to ')[0]!), ...(await m.deleted()).filter((one) => one.endsWith('trashed')).map((one) => one.split(',')[0]!)];
    expect([...new Set(told)].sort()).toEqual(['a.pdf', 'b.pdf']);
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
