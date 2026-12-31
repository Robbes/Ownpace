// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FAILURE WHOSE FILE IS GONE (0058 T21, 2026-12-31).
 *
 * *Rename the file in the old account*, says the app of a name that the new account does not take. Whoever did
 * so had the file copied, and its old name went on waiting on *Could not be copied* for an answer. The same for a
 * file that its owner threw away. Over the real pass.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, DELETION_CONFIRMATIONS, fileNaturalKeyHash, type FileSource, type FileTargetWriter, type RawFileItem } from '@openmig/shared';
import { runFileSync } from './dav-sync.ts';
import { runDomainSync } from './domain-sync.ts';
import { MemoryCursorStore, MemoryLedger } from './__testing__/memory.ts';

const TENANT = asTenantId('0058a210-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0058a210-e29b-41d4-a716-446655440002');

beforeEach(() => {
  for (const said of ['log', 'info', 'warn'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const folderOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/**
 * A migration of a test's own files. The old account names a file by its id, or by where it is as a WebDAV
 * server does, and hands over what came or changed since it was last asked. The new one refuses what a test says.
 */
function migration(names: 'by an id' | 'by where it is' = 'by where it is') {
  const files = new Map<string, { id: string; text: string; at: number }>();
  const [refuses, away, closed, cannotRead] = [new Set<string>(), new Set<string>(), new Set<string>(), new Set<string>()];
  const holds = new Map<string, string>();
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  let [clock, ids] = [0, 0];
  const isAway = (path: string) => [...away].some((folder) => path === folder || path.startsWith(`${folder}/`));
  const own = (folder: string) => [...files.keys()].filter((path) => folderOf(path) === folder && !isAway(path)).sort();
  const refOf = (path: string) => (names === 'by an id' ? files.get(path)!.id : `/dav/${path}`);
  const item = (path: string): RawFileItem['item'] => {
    const { text, at } = files.get(path)!;
    return { path, name: path.split('/').pop()!, isDirectory: false, size: text.length, modifiedAt: '2026-06-19T09:00:00Z', sourceRef: refOf(path), etag: `v${at}` };
  };
  const readable = (path: string) => !cannotRead.has(path);
  const source = {
    listFolders: async () => ['', ...new Set([...files.keys()].filter((path) => !isAway(path)).map(folderOf).filter(Boolean))].sort().map((path) => ({ path })),
    listSince: async ({ path }: { path: string }, cursor?: { readonly value: string }) => {
      if (closed.has(path)) throw new Error('404 Not Found');
      const came = own(path).filter((one) => files.get(one)!.at > Number(cursor?.value ?? 0));
      return {
        items: came.filter(readable).map((one) => ({ item: item(one) })),
        unreadableItems: own(path).filter((one) => !readable(one)).map((one) => ({ ref: refOf(one), error: new Error('it is not a file as we know them') })),
        nextCursor: { value: String(clock) },
      };
    },
    listKeys: async ({ path }: { path: string }) => own(path).filter(readable),
    fetch: async (listed: RawFileItem['item']) => ({ item: listed, content: new TextEncoder().encode(files.get(listed.path)!.text) }),
  } as unknown as FileSource;
  const target = {
    ensureDirectory: async ({ path }: { path: string }) => path,
    upsertFile: async (_folder: string, { item: { path }, content }: RawFileItem, options?: { overwrite?: boolean }) => {
      if (refuses.has(path)) throw new Error(`PUT failed for ${path} with status 403: this name is not allowed here`);
      if (!options?.overwrite && holds.has(path)) return { targetId: path, created: false, adopted: true };
      holds.set(path, new TextDecoder().decode(content));
      return options?.overwrite ? { targetId: path, created: false, updated: true } : { targetId: path, created: true };
    },
  } as unknown as FileTargetWriter;
  const pass = async (more: Partial<Parameters<typeof runFileSync>[0]> = {}) =>
    runFileSync({ tenantId: TENANT, mappingId: MAPPING, source, target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true, ...more });
  const nameOf = async (key: string) => (await ledger.find(TENANT, MAPPING, 'file', key))?.naturalKey ?? key;
  return {
    refuses, away, closed, cannotRead, ledger, source, pass,
    passes: async (times: number) => {
      for (let i = 0; i < times; i += 1) await pass();
    },
    put: (path: string, text = `text of ${path}`) => files.set(path, { id: files.get(path)?.id ?? `id-${(ids += 1)}`, text, at: (clock += 1) }),
    rename(from: string, to: string): void {
      files.set(to, { ...files.get(from)!, at: (clock += 1) });
      files.delete(from);
    },
    throwAway: (path: string) => files.delete(path),
    holds: () => Object.fromEntries([...holds].sort(([a], [b]) => (a < b ? -1 : 1))),
    notCopied: async () => Promise.all((await ledger.listFailures(TENANT, MAPPING, 'file')).map(({ naturalKeyHash }) => nameOf(naturalKeyHash))),
    deleted: async () => Promise.all((await ledger.listDeletions(TENANT, MAPPING, 'file')).map(({ naturalKeyHash }) => nameOf(naturalKeyHash))),
  };
}

/** One file that the new account refuses, and one that it takes. */
async function withARefusedName(names?: Parameters<typeof migration>[0]) {
  const m = migration(names);
  m.put('Work/plan.txt');
  m.put('Work/con.txt');
  m.refuses.add('Work/con.txt');
  await m.pass();
  expect(await m.notCopied(), 'or this says nothing').toEqual(['Work/con.txt']);
  return m;
}

describe('a file that was not copied, and has another name since', () => {
  it('is no failure any more in the pass that copies it, where the old account says that it is the same file', async () => {
    const m = await withARefusedName('by an id');
    m.rename('Work/con.txt', 'Work/connection.txt');
    expect(await m.pass()).toMatchObject({ created: 1, failed: 0, superseded: 1 });
    expect(await m.notCopied()).toEqual([]);
    expect(Object.keys(m.holds())).toEqual(['Work/connection.txt', 'Work/plan.txt']);
  });

  it('and where it does not, once that was so in as many passes as a deletion takes to be told', async () => {
    const m = await withARefusedName();
    m.rename('Work/con.txt', 'Work/connection.txt');
    expect(await m.pass()).toMatchObject({ created: 1, superseded: 0 });
    for (let i = 2; i < DELETION_CONFIRMATIONS; i += 1) await m.pass();
    // Nothing was there to delete, and nobody is shown one that is being counted either.
    expect([await m.notCopied(), await m.deleted()]).toEqual([['Work/con.txt'], []]);
    expect(await m.pass()).toMatchObject({ created: 0, superseded: 1 });
    expect([await m.notCopied(), await m.deleted()]).toEqual([[], []]);
  });

  it('also after its fifth try, when it waited for a decision', async () => {
    const m = await withARefusedName('by an id');
    await m.passes(6);
    expect(await m.ledger.listFailures(TENANT, MAPPING, 'file')).toMatchObject([{ needsDecision: true }]);
    m.rename('Work/con.txt', 'Work/connection.txt');
    await m.pass();
    expect(await m.notCopied()).toEqual([]);
  });
});

it('it is its own folder that says so: another one that was not looked through changes nothing', async () => {
  const m = await withARefusedName('by an id');
  m.put('Closed/a.txt');
  m.closed.add('Closed');
  m.rename('Work/con.txt', 'Work/connection.txt');
  await m.pass();
  expect(await m.notCopied()).toEqual([]);
});

describe('a file that was not copied, and was thrown away since', () => {
  it('is no failure any more, and nobody is asked about a copy that never was', async () => {
    const m = await withARefusedName();
    m.throwAway('Work/con.txt');
    await m.passes(DELETION_CONFIRMATIONS + 2);
    expect(await m.notCopied()).toEqual([]);
    expect(await m.deleted()).toEqual([]);
  });

  it('is tried again when it comes back', async () => {
    const m = await withARefusedName();
    m.throwAway('Work/con.txt');
    await m.passes(DELETION_CONFIRMATIONS + 1);
    m.put('Work/con.txt');
    expect(await m.pass()).toMatchObject({ failed: 1 });
    expect(await m.notCopied()).toEqual(['Work/con.txt']);
    m.refuses.clear();
    expect(await m.pass()).toMatchObject({ created: 1 });
    expect(await m.notCopied()).toEqual([]);
  });
});

describe('a share that was away for a while, and is there again with nothing changed in it', () => {
  it.each([DELETION_CONFIRMATIONS - 1, DELETION_CONFIRMATIONS + 1])('has its failures again, after %i passes without it', async (times) => {
    const m = await withARefusedName();
    // Past its fifth try, so that nothing but this has the pass look at it again.
    await m.passes(6);
    m.away.add('Work');
    await m.passes(times);
    m.away.clear();
    m.refuses.clear();
    m.put('elsewhere.txt');
    await m.passes(2);
    // One that nobody missed long enough still waits for its owner; one that ended is tried, and copied now.
    expect([await m.notCopied(), Object.keys(m.holds())]).toEqual(
      times < DELETION_CONFIRMATIONS ? [['Work/con.txt'], ['Work/plan.txt', 'elsewhere.txt']] : [[], ['Work/con.txt', 'Work/plan.txt', 'elsewhere.txt']],
    );
  });

  it('counts the passes in a row alone', async () => {
    const m = await withARefusedName();
    // Past its fifth try here too, so that no pass hands it over.
    await m.passes(6);
    const waits = async () => (await m.ledger.listFailures(TENANT, MAPPING, 'file')).map(({ attempts }) => attempts);
    for (let i = 0; i < DELETION_CONFIRMATIONS + 2; i += 1) {
      m.away.add('Work');
      for (let n = 1; n < DELETION_CONFIRMATIONS; n += 1) {
        await m.pass();
        expect(await waits(), `away for the ${i + 1}th time`).toEqual([5]);
      }
      m.away.clear();
      await m.pass();
      expect(await waits(), `back for the ${i + 1}th time`).toEqual([5]);
    }
  });
});

describe('a copy to which a change could not be written', () => {
  async function withAChangeRefused() {
    const m = migration();
    m.put('Work/plan.txt');
    m.put('Work/list.txt', 'one');
    await m.pass();
    m.put('Work/list.txt', 'two');
    m.refuses.add('Work/list.txt');
    await m.pass();
    expect([await m.notCopied(), m.holds()['Work/list.txt']], 'or this says nothing').toEqual([['Work/list.txt'], 'one']);
    return m;
  }

  it('is told as deleted once its file is gone, and is no failure any more', async () => {
    const m = await withAChangeRefused();
    m.throwAway('Work/list.txt');
    await m.passes(DELETION_CONFIRMATIONS);
    expect([await m.notCopied(), await m.deleted()]).toEqual([[], ['Work/list.txt']]);
  });

  it('gets that change after all when its folder was only away', async () => {
    const m = await withAChangeRefused();
    m.away.add('Work');
    await m.passes(DELETION_CONFIRMATIONS + 1);
    m.away.clear();
    m.refuses.clear();
    await m.passes(2);
    expect([await m.notCopied(), await m.deleted(), m.holds()['Work/list.txt']]).toEqual([[], [], 'two']);
  });
});

describe('a failure stays while nobody can say that its file is gone', () => {
  const twiceAndMore = DELETION_CONFIRMATIONS + 2;

  it('when its folder, or one around it, would not be listed', async () => {
    const m = await withARefusedName();
    m.put('Work/2026/con.txt');
    m.refuses.add('Work/2026/con.txt');
    await m.pass();
    m.closed.add('Work');
    // The folder below a closed one is not named either.
    m.away.add('Work/2026');
    await m.passes(twiceAndMore);
    expect((await m.notCopied()).sort()).toEqual(['Work/2026/con.txt', 'Work/con.txt']);
  });

  it.each([
    ['in a test migration, which lists what carries its marker alone', (m: Awaited<ReturnType<typeof withARefusedName>>) => ({ source: { ...m.source, markedOnly: true as const } })],
    ['after the switch, when the old account decides no more', () => ({ sourceIsAuthorityOnExistence: false })],
    ['when the switch was made while the pass ran', () => ({ stillTheAuthority: async () => false })],
  ] as const)('%s', async (_which, more) => {
    const m = await withARefusedName();
    m.throwAway('Work/con.txt');
    for (let i = 0; i < twiceAndMore; i += 1) await m.pass(more(m));
    expect(await m.notCopied()).toEqual(['Work/con.txt']);
  });

  it('where the source gives what changed alone, and never says what a folder holds', async () => {
    const m = await withARefusedName();
    await m.passes(6);
    const { listKeys: _never, ...source } = m.source;
    for (let i = 0; i < twiceAndMore; i += 1) {
      await m.pass({ source });
      expect(await m.notCopied(), `after pass ${i + 1}`).toEqual(['Work/con.txt']);
    }
  });

  it('while any folder was not looked through, where the failure does not say in which one its file was', async () => {
    const m = migration();
    m.put('Work/plan.txt');
    // As every failure was before one kept its folder.
    const old = { tenantId: TENANT, mappingId: MAPPING, itemType: 'file', naturalKeyHash: fileNaturalKeyHash('Work/con.txt'), naturalKey: 'Work/con.txt', contentHash: '', targetId: '', createdAt: '2026-08-01T09:00:00Z', sizeBytes: 0, status: 'failed' } as const;
    await m.ledger.recordFailure(old, 'PUT failed with status 403', { side: 'target' });
    m.put('Closed/a.txt');
    m.closed.add('Closed');
    await m.passes(twiceAndMore);
    expect(await m.notCopied()).toEqual(['Work/con.txt']);
    m.closed.clear();
    await m.passes(DELETION_CONFIRMATIONS);
    expect(await m.notCopied()).toEqual([]);
  });

  it('where the source names a file by its id, and cannot read any more what it is called', async () => {
    const m = await withARefusedName('by an id');
    m.cannotRead.add('Work/con.txt');
    await m.passes(twiceAndMore);
    expect(await m.notCopied()).toContain('Work/con.txt');
  });

  it('where its owner answers while the pass runs: the answer stands, and no absence is counted', async () => {
    const m = await withARefusedName();
    const naturalKeyHash = (await m.ledger.listFailures(TENANT, MAPPING, 'file'))[0]!.naturalKeyHash;
    m.throwAway('Work/con.txt');
    const answered = { ...m.source, listKeys: async (folder: { path: string }) => (await m.ledger.resolveFailure(TENANT, MAPPING, naturalKeyHash, 'accept'), m.source.listKeys!(folder)) };
    await m.pass({ source: answered });
    await m.passes(twiceAndMore);
    const row = (await m.ledger.find(TENANT, MAPPING, 'file', naturalKeyHash))!;
    expect([row.status, row.absentPasses ?? 0]).toEqual(['left_behind', 0]);
  });

  it('where the source names a file and cannot read it, until it names it no more', async () => {
    const m = migration();
    m.put('Work/plan.txt');
    m.put('Work/odd.txt');
    m.cannotRead.add('Work/odd.txt');
    for (let i = 0; i < twiceAndMore; i += 1) {
      await m.pass();
      expect(await m.notCopied(), `after pass ${i + 1}`).toEqual(['/dav/Work/odd.txt']);
    }
    m.throwAway('Work/odd.txt');
    await m.passes(DELETION_CONFIRMATIONS);
    expect(await m.notCopied()).toEqual([]);
  });
});

it('of a calendar, says nothing: an appointment that cannot be read has no key, and is named on every pass', async () => {
  const ledger = new MemoryLedger();
  const pass = () =>
    runDomainSync<unknown, unknown, { key: string }, { path: string }>({
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
      tenantId: TENANT,
      mappingId: MAPPING,
      domain: 'calendar',
      source: {},
      target: {},
      ledger,
      listFolders: async () => [{ path: '/work/' }],
      // From the beginning, every time: no cursor is kept.
      listSince: async () => ({ items: [{ key: 'plan' }], unreadableItems: [{ ref: '/work/odd.ics', error: new Error('no event in it') }], nextCursor: { value: 'read' } }),
      fetchRaw: async () => ({ raw: 'x', sizeBytes: 1 }),
      upsert: async () => ({ targetId: 'c-1', created: true }),
      naturalKey: (item) => item.key,
      contentHash: () => 'h',
      ensureCollection: async () => 'work',
    });
  for (let i = 0; i < DELETION_CONFIRMATIONS + 3; i += 1) {
    await pass();
    expect((await ledger.listFailures(TENANT, MAPPING, 'calendar')).length, `after pass ${i + 1}`).toBe(1);
  }
});
