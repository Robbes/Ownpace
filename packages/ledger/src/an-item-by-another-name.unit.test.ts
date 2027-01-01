// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ITEM GOES BY ANOTHER NAME, AND ITS COPY IS STILL THIS ONE (0058 T19, 2026-12-31).
 *
 * To Cirrux Drive *photos* and *Photos* are one folder. When the old account changes the one into the
 * other, the copy of each file in it stays the copy it was, and its row goes on under the new key. It is
 * the one place where a row's key changes. The pass is in core (`two-names-in-one`), over a stand-in for
 * the ledger. Here are the same two operations on the real schema, a whole pass over it, and the check,
 * to which such a copy is listed under the name it was made by.
 *
 * UUID family 00580019-e29b-41d4-a716-4466554402XX.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRealVerificationDeps, runVerification } from '@openmig/core';
import { fileNaturalKeyHash } from '@openmig/shared';
import type { LedgerRecord, MappingId, TargetReindexer, TenantId } from '@openmig/shared';
import { createLedgerVerificationReader, pgliteDriver, PgLedger, runMigrations, withTenant } from './index.ts';
import type { LedgerDriver } from './index.ts';

const P = '00580019-e29b-41d4-a716-4466554402';
const TENANT = `${P}01` as TenantId;
const OTHER_TENANT = `${P}02` as TenantId;
const MAPPING = `${P}31` as MappingId;
const OTHER_MAPPING = `${P}32` as MappingId;

let driver: LedgerDriver;

async function sql<T = unknown>(text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as T[];
  } finally {
    await conn.release();
  }
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  for (const [tenant, n] of [[TENANT, 1], [OTHER_TENANT, 2]] as const) {
    await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [tenant, `names ${n}`]);
    await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','webdav','w','{}'::jsonb,'connected')`, [`${P}1${n}`, tenant]);
    await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user',$4)`, [`${P}2${n}`, tenant, `${P}1${n}`, `m${n}@example.invalid`]);
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [`${P}3${n}`, tenant, `${P}2${n}`]);
  }
  // 120s: a PGlite cluster and the full migration chain, which a loaded runner has taken past 10s.
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  await sql('DELETE FROM item WHERE mapping_id IN ($1, $2)', [MAPPING, OTHER_MAPPING]);
});

const as = <T>(work: (ledger: PgLedger) => Promise<T>, tenant = TENANT) => withTenant(driver, tenant, async (db) => work(new PgLedger(db)));
const key = fileNaturalKeyHash;

const row = (path: string, more: Partial<LedgerRecord> = {}): LedgerRecord => ({
  tenantId: TENANT,
  mappingId: MAPPING,
  itemType: 'file',
  naturalKeyHash: key(path),
  naturalKey: path,
  contentHash: `bytes of ${path}`,
  targetId: `id of ${path}`,
  createdAt: '2026-12-01T00:00:00Z',
  sizeBytes: 10,
  status: 'copied',
  sourceRef: `ref of ${path}`,
  sourceVersion: 'v1',
  targetVersion: 't1',
  collection: path.split('/').slice(0, -1).join('/') || '/',
  ...more,
});
const copied = (path: string, more: Partial<LedgerRecord> = {}) => as((ledger) => ledger.recordIfAbsent(row(path, more)), more.tenantId ?? TENANT);
const find = (path: string) => as((ledger) => ledger.find(TENANT, MAPPING, 'file', key(path)));
const rename = (from: string, to: string) =>
  as((ledger) => ledger.renameItem(TENANT, MAPPING, 'file', key(from), { naturalKeyHash: key(to), naturalKey: to, collection: to.split('/').slice(0, -1).join('/') || '/', sourceRef: `ref of ${to}` }));
const stand = () => as((ledger) => ledger.whereCopiesStand(TENANT, MAPPING, 'file'));

describe('a row whose item goes by another name', () => {
  it('goes on under the new key with everything it says of the copy, and without what it said of the old name', async () => {
    await copied('photos/a.txt');
    const before = await sql<{ id: string; first_seen_at: Date }>('SELECT id, first_seen_at FROM item WHERE mapping_id = $1', [MAPPING]);
    await as(async (ledger) => {
      await ledger.recordAbsent(TENANT, MAPPING, 'file', key('photos/a.txt'));
      await ledger.recordMove(TENANT, MAPPING, 'file', key('photos/a.txt'), 'Elsewhere');
    });
    expect(await rename('photos/a.txt', 'Photos/a.txt')).toBe(true);
    expect(await find('photos/a.txt')).toBeUndefined();
    const now = await find('Photos/a.txt');
    expect(now).toMatchObject({
      naturalKey: 'Photos/a.txt',
      collection: 'Photos',
      sourceRef: 'ref of Photos/a.txt',
      targetId: 'id of photos/a.txt',
      contentHash: 'bytes of photos/a.txt',
      sourceVersion: 'v1',
      targetVersion: 't1',
      status: 'copied',
    });
    expect(now?.absentPasses ?? 0).toBe(0);
    expect(now?.movedToCollection).toBeUndefined();
    // The same row: a copy that was made once counts once.
    expect(await sql('SELECT id, first_seen_at FROM item WHERE mapping_id = $1', [MAPPING])).toEqual(before);
    expect(await as((ledger) => ledger.listMoves(TENANT, MAPPING, 'file'))).toEqual([]);
    expect(await as((ledger) => ledger.listDeletions(TENANT, MAPPING, 'file'))).toEqual([]);
  });

  it('takes the place of a try that failed under the new name, which is a failure no more', async () => {
    await copied('photos/a.txt');
    await as((ledger) => ledger.recordFailure(row('Photos/a.txt', { status: 'failed', targetId: '' }), 'refused', { park: true }));
    expect(await as((ledger) => ledger.listFailures(TENANT, MAPPING, 'file'))).toHaveLength(1);
    expect(await rename('photos/a.txt', 'Photos/a.txt')).toBe(true);
    expect(await find('Photos/a.txt')).toMatchObject({ status: 'copied', targetId: 'id of photos/a.txt' });
    expect(await as((ledger) => ledger.listFailures(TENANT, MAPPING, 'file'))).toEqual([]);
  });

  it('is left alone where the new name has a copy of its own, or its item was left behind or removed', async () => {
    await copied('photos/a.txt');
    await copied('Photos/a.txt');
    expect(await rename('photos/a.txt', 'Photos/a.txt')).toBe(false);
    expect(await find('photos/a.txt')).toMatchObject({ targetId: 'id of photos/a.txt' });
    expect(await find('Photos/a.txt')).toMatchObject({ targetId: 'id of Photos/a.txt' });

    // One that could not be written over the last time has its copy too.
    await copied('photos/d.txt');
    await copied('Photos/d.txt', { status: 'failed' });
    expect(await rename('photos/d.txt', 'Photos/d.txt')).toBe(false);
    expect(await find('Photos/d.txt')).toMatchObject({ status: 'failed', targetId: 'id of Photos/d.txt' });

    await copied('photos/b.txt', { status: 'tombstoned' });
    await copied('photos/c.txt', { status: 'left_behind' });
    expect(await rename('photos/b.txt', 'Photos/b.txt')).toBe(false);
    expect(await rename('photos/c.txt', 'Photos/c.txt')).toBe(false);
    expect(await rename('photos/never.txt', 'Photos/never.txt')).toBe(false);
    expect(await find('photos/b.txt')).toMatchObject({ status: 'tombstoned' });
  });

  it('is followed by what moved to it before', async () => {
    await copied('old/a.txt');
    await copied('photos/a.txt');
    await sql('UPDATE item SET moved_to_collection = $1, moved_to_natural_key_hash = $2 WHERE natural_key_hash = $3', ['photos', key('photos/a.txt'), key('old/a.txt')]);
    expect(await rename('photos/a.txt', 'Photos/a.txt')).toBe(true);
    expect(await find('old/a.txt')).toMatchObject({ movedToNaturalKeyHash: key('Photos/a.txt') });
  });

  it('goes to another collection under the key it has, and what was said of it in the first goes', async () => {
    // A contact that was put in another address book, where the new account has one for both (0092 T22).
    await copied('noor.txt', { collection: 'Contacts' });
    await as((ledger) => ledger.recordMove(TENANT, MAPPING, 'file', key('noor.txt'), 'Work'));
    const go = (collection: string) =>
      as((ledger) => ledger.renameItem(TENANT, MAPPING, 'file', key('noor.txt'), { naturalKeyHash: key('noor.txt'), collection, sourceRef: `noor in ${collection}` }));
    expect(await go('Work')).toBe(true);
    const now = await find('noor.txt');
    expect(now).toMatchObject({ collection: 'Work', sourceRef: 'noor in Work', naturalKey: 'noor.txt', targetId: 'id of noor.txt', sourceVersion: 'v1', status: 'copied' });
    expect(now?.movedToCollection).toBeUndefined();
    expect(await sql('SELECT 1 FROM item WHERE mapping_id = $1', [MAPPING])).toHaveLength(1);

    // Not one whose copy its owner had removed.
    await sql(`UPDATE item SET status = 'tombstoned' WHERE mapping_id = $1`, [MAPPING]);
    expect(await go('Club')).toBe(false);
    expect(await find('noor.txt')).toMatchObject({ collection: 'Work' });
  });

  it('is of this migration alone', async () => {
    await copied('photos/a.txt', { tenantId: OTHER_TENANT, mappingId: OTHER_MAPPING });
    expect(await rename('photos/a.txt', 'Photos/a.txt')).toBe(false);
    expect(await stand()).toEqual([]);
  });
});

describe('a file that keeps its number under every name it has had (0058 T22)', () => {
  const N = { sourceRef: 'number 7' };
  const found = async () => (await as((ledger) => ledger.findBySourceRef(TENANT, MAPPING, 'file', 'number 7')))?.naturalKey;
  const failed = (path: string) => as((ledger) => ledger.recordFailure(row(path, { ...N, status: 'failed', targetId: '' }), 'refused', { park: true }));

  // Each pair both ways round, for the order they were written in decides nothing.
  it.each([[['a.txt', 'Old/a.txt']], [['Old/a.txt', 'a.txt']]])('is found where it is now, and not where it was told to have moved from: %s', async (paths) => {
    for (const path of paths) await copied(path, N);
    await as((ledger) => ledger.recordMove(TENANT, MAPPING, 'file', key('a.txt'), 'Old', key('Old/a.txt')));
    expect(await found()).toBe('Old/a.txt');
    // That move is still asked about, once the file is somewhere else again.
    expect(await as((ledger) => ledger.renameItem(TENANT, MAPPING, 'file', key('Old/a.txt'), { naturalKeyHash: key('b.txt'), naturalKey: 'b.txt', collection: '/' }))).toBe(true);
    expect(await found()).toBe('b.txt');
    expect(await as((ledger) => ledger.listMoves(TENANT, MAPPING))).toMatchObject([{ naturalKeyHash: key('a.txt') }]);
  });

  it.each([['before'], ['after']])('is found by the name its copy has, and not by one that failed %s it', async (when) => {
    if (when === 'before') await failed('a?.txt');
    await copied('a.txt', N);
    if (when === 'after') await failed('a?.txt');
    expect(await found()).toBe('a.txt');
    expect(await as((ledger) => ledger.endFailure(TENANT, MAPPING, 'file', key('a?.txt'), key('a.txt')))).toBe(true);
    expect(await found()).toBe('a.txt');
  });

  it.each([['before'], ['after']])('is found by the copy we made, and not by a file of their own that was there %s it', async (when) => {
    // It was given a name under which its owner had one in the new account (0055 T5).
    if (when === 'before') await copied('Work/a.txt', { ...N, status: 'adopted' });
    await copied('a.txt', N);
    if (when === 'after') await copied('Work/a.txt', { ...N, status: 'adopted' });
    expect(await found()).toBe('a.txt');
  });

  it('is found by the one that has a copy, before one whose copy was removed, whatever number each was copied under', async () => {
    // What was put back where a copy was removed goes by that place's number, and its own copy went along (0092 T34, T35).
    await copied('a.txt', N);
    await sql(`UPDATE item SET status = 'tombstoned' WHERE mapping_id = $1`, [MAPPING]);
    expect(await found(), 'the only one there is').toBe('a.txt');
    await copied('b.txt', { sourceRef: 'number 6' });
    await as((ledger) => ledger.recordMove(TENANT, MAPPING, 'file', key('b.txt'), 'Old'));
    await as((ledger) => ledger.recordMovedRef(TENANT, MAPPING, 'file', key('b.txt'), 'number 7'));
    expect(await found()).toBe('b.txt');
  });

  it('and where none has one, by the one whose copy was removed, before a try that is over', async () => {
    // So that it stays removed. The app's own advice is to give a file another name when its first one is refused.
    await failed('a?.txt');
    await copied('a.txt', N);
    await as((ledger) => ledger.endFailure(TENANT, MAPPING, 'file', key('a?.txt'), key('a.txt')));
    await sql(`UPDATE item SET status = 'tombstoned' WHERE mapping_id = $1 AND status = 'copied'`, [MAPPING]);
    expect(await as((ledger) => ledger.findBySourceRef(TENANT, MAPPING, 'file', 'number 7'))).toMatchObject({ naturalKey: 'a.txt', status: 'tombstoned' });
  });

  it('and the row of something without a copy is of its last try, while one with a copy says what that holds', async () => {
    const hash = async (path: string) => (await find(path))?.contentHash;
    const tried = (path: string, contentHash: string) => as((ledger) => ledger.recordFailure(row(path, { status: 'failed', targetId: '', contentHash }), 'it broke off'));
    await tried('a.txt', 'what it says');
    expect(await hash('a.txt')).toBe('what it says');
    // The old account would not hand it over this time (0149 T8).
    await tried('a.txt', '');
    expect(await hash('a.txt')).toBe('');
    await tried('a.txt', 'what it says now');
    expect(await hash('a.txt')).toBe('what it says now');

    await copied('b.txt', { contentHash: 'what its copy holds' });
    await tried('b.txt', 'what it says now');
    expect(await find('b.txt')).toMatchObject({ status: 'failed', contentHash: 'what its copy holds', targetId: 'id of b.txt' });
  });

  it('is found by the try that is under way, before one that is over', async () => {
    await failed('a?.txt');
    await as((ledger) => ledger.endFailure(TENANT, MAPPING, 'file', key('a?.txt')));
    await failed('b?.txt');
    expect(await found()).toBe('b?.txt');
  });

  it('is found by its own number, before one that only moved to that number since', async () => {
    await copied('b.txt', { sourceRef: 'number 6' });
    await as((ledger) => ledger.recordMove(TENANT, MAPPING, 'file', key('b.txt'), 'Old', key('Old/a.txt')));
    await as((ledger) => ledger.recordMovedRef(TENANT, MAPPING, 'file', key('b.txt'), 'number 7'));
    expect(await found()).toBe('b.txt');
    await copied('Old/a.txt', N);
    expect(await found()).toBe('Old/a.txt');
  });
});

describe('where the copies stand', () => {
  it('is said of each row that has one, also of one that could not be written over the last time', async () => {
    await copied('a.txt');
    await copied('b.txt', { status: 'adopted' });
    await copied('c.txt', { status: 'failed' });
    await copied('d.txt', { status: 'failed', targetId: '' });
    await copied('e.txt', { status: 'left_behind' });
    await copied('f.txt', { status: 'tombstoned' });
    const at = (path: string) => ({ targetId: `id of ${path}`, naturalKeyHash: key(path) });
    expect([...(await stand())].sort((a, b) => (a.targetId < b.targetId ? -1 : 1))).toEqual([at('a.txt'), at('b.txt'), at('c.txt')]);
  });
});

describe('the check of a file that the new account has under another name', () => {
  const checked = async (listed: ReadonlyArray<{ readonly naturalKey: string; readonly targetId: string }>) => {
    const holding = {
      async *listEntries() {
        for (const one of listed) yield { ...one, mailboxId: '', sizeBytes: 10 };
      },
      contentHashFor: async ({ targetId }: { targetId: string }) => targetId.replace('id of', 'bytes of'),
    } as unknown as TargetReindexer;
    const config = { checksumSamplePercentage: 100, minSampleSize: 100, maxSampleSize: 100, requiredMatchPercentage: 1, maxDiscrepancyPercentage: 0, verifyMail: false, verifyCalendar: false, verifyContacts: false, verifyFiles: true, verifyTasks: false };
    const { files } = await withTenant(driver, TENANT, async (db) =>
      runVerification(
        createRealVerificationDeps({ tenantId: TENANT, mappingId: MAPPING, config, verificationReader: createLedgerVerificationReader({ db }), targetReindexers: { files: holding } }),
      ),
    );
    return files;
  };

  it('finds it by the id it has there: not missing, not one too many, and with the right bytes', async () => {
    // The account had a folder Photos, and the old one's is photos.
    await copied('photos/a.txt');
    await copied('photos/b.txt');
    const files = await checked([
      { naturalKey: 'Photos/a.txt', targetId: 'id of photos/a.txt' },
      { naturalKey: 'Photos/b.txt', targetId: 'id of photos/b.txt' },
    ]);
    expect(files).toMatchObject({ status: 'PASS', sourceCount: 2, targetCount: 2, missingOnTarget: 0, extraOnTarget: 0, checksumMatches: 2, totalBytesTarget: 20 });
  });

  it('and of two that are one there it misses the one that was not copied, and not the other', async () => {
    await copied('photos/a.txt');
    await as((ledger) => ledger.recordFailure(row('Photos/a.txt', { status: 'failed', targetId: '' }), 'one name', { park: true }));
    // Listed by the name of the folder that the account had, which is the name of the one that failed.
    expect(await checked([{ naturalKey: 'Photos/a.txt', targetId: 'id of photos/a.txt' }])).toMatchObject({ sourceCount: 2, targetCount: 1, missingOnTarget: 1, extraOnTarget: 0, checksumMatches: 1 });
  });

  it.each([['before'], ['after']])('and one that stands under the first name of another is itself, written %s it', async (when) => {
    if (when === 'before') await copied('a.txt');
    await copied('b.txt', { targetId: 'id of a.txt' });
    if (when === 'after') await copied('a.txt');
    expect(await checked([{ naturalKey: 'a.txt', targetId: 'id of a.txt' }])).toMatchObject({ sourceCount: 2, targetCount: 1, missingOnTarget: 1, checksumMatches: 1 });
  });

  it('and of files that took each other’s names after the switch it finds each where its copy stayed (0058 T22)', async () => {
    // *report* became *report-old*, and then *report-new* became *report*.
    await copied('report-old.txt', { targetId: 'id of report.txt', contentHash: 'bytes of report.txt' });
    await copied('report.txt', { targetId: 'id of report-new.txt', contentHash: 'bytes of report-new.txt' });
    const files = await checked(['report.txt', 'report-new.txt'].map((name) => ({ naturalKey: name, targetId: `id of ${name}` })));
    expect(files).toMatchObject({ status: 'PASS', targetCount: 2, missingOnTarget: 0, extraOnTarget: 0, checksumMatches: 2, checksumMismatches: 0 });
  });

  it('and still says that one is missing', async () => {
    await copied('photos/a.txt');
    await copied('photos/b.txt');
    expect(await checked([{ naturalKey: 'Photos/a.txt', targetId: 'id of photos/a.txt' }])).toMatchObject({ sourceCount: 2, targetCount: 1, missingOnTarget: 1 });
  });
});
