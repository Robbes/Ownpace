// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A COPY THE OWNER HAD REMOVED IS NOT MISSING, against a real database
 * (ADR-0024, ADR-0030; 0179 T11, 2026-12-30).
 *
 * Somebody deletes a file in their old account and says on *Deleted in the old
 * account* that it goes from the new one too. Or they move one, and have its old
 * copy removed on *Moved in the old account*. The row stays as the record of
 * that, `tombstoned`. The check then counted it among what belongs in the new
 * account, found no copy, and said that a file was missing: of a few files
 * enough to keep somebody from switching over, and of thousands a wrong warning
 * for good. `isOnTarget` says in its own words what that does (*"turning a
 * completed decision into a verification failure"*), and nothing held the check's
 * four queries to it. The nightly gate found it on the first night it had a copy
 * removed and then checked.
 *
 * So, on PGlite as `app_user`, through the real migrations:
 *
 *  1. for EVERY status a row can have, the four readers count the row exactly when
 *     `isOnTarget` says it is there, or when it failed and is still owed. A status
 *     that is added later is asked for here too;
 *  2. the whole check passes once a deletion and a move were carried out through
 *     the ledger's own methods, and still finds a copy that is really gone.
 *
 * UUID family ad24ce03-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createRealVerificationDeps, runVerification } from '@openmig/core';
import { fileNaturalKeyHash, isOnTarget, removedFileKeyHash } from '@openmig/shared';
import type { LedgerRecord, MappingId, TargetReindexer, TenantId } from '@openmig/shared';
import { ConfirmationStore, createLedgerVerificationReader, pgliteDriver, PgLedger, readFirstCopyCounts, runMigrations, withTenant } from './index.ts';
import type { LedgerDriver } from './index.ts';
import * as schema from './schema-pg.ts';

const TENANT = 'ad24ce03-e29b-41d4-a716-446655440001' as TenantId;
const CONN = 'ad24ce03-e29b-41d4-a716-446655440011';
const BOX = 'ad24ce03-e29b-41d4-a716-446655440021';
const MAPPING = 'ad24ce03-e29b-41d4-a716-446655440031' as MappingId;

let driver: LedgerDriver;

const ledger = <T>(run: (l: PgLedger) => Promise<T>) =>
  withTenant(driver, TENANT, async (db) => run(new PgLedger(db)));

const put = (path: string) =>
  ledger((l) =>
    l.recordIfAbsent({
      tenantId: TENANT,
      mappingId: MAPPING,
      itemType: 'file',
      naturalKeyHash: fileNaturalKeyHash(path),
      contentHash: `bytes of ${path.split('/').at(-1)}`,
      targetId: `t/${path}`,
      createdAt: '2026-12-30T00:00:00Z',
      sizeBytes: 10,
      status: 'copied',
      collection: path.split('/').slice(0, -1).join('/') || '/',
    } satisfies LedgerRecord),
  );

async function sql(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'removed']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','webdav','w','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','m@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  await sql(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status)
     VALUES ($1,$2,$3,'active')`,
    [MAPPING, TENANT, BOX],
  );
  // 120s: a PGlite cluster and the full migration chain, which a loaded runner has taken past 10s.
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  await sql('DELETE FROM item WHERE mapping_id = $1', [MAPPING]);
});

describe('what the check measures by', () => {
  const STATUSES = schema.item.status.enumValues;

  it('is each row that is there or still owed, whatever its status, and by all four readers', async () => {
    expect(STATUSES).toEqual(expect.arrayContaining(['copied', 'failed', 'left_behind', 'superseded', 'tombstoned']));
    for (const status of STATUSES) {
      await put(status);
      await sql('UPDATE item SET status = $1 WHERE mapping_id = $2 AND natural_key_hash = $3', [status, MAPPING, fileNaturalKeyHash(status)]);
    }
    const belongs = STATUSES.filter((status) => status === 'failed' || isOnTarget(status));
    expect(belongs.length).toBe(STATUSES.length - 3);
    const read = await withTenant(driver, TENANT, async (db) => {
      const reader = createLedgerVerificationReader({ db });
      return {
        count: await reader.countItems(TENANT, MAPPING, 'file'),
        bytes: await reader.totalSizeBytes(TENANT, MAPPING, 'file'),
        samples: (await reader.getSamples(TENANT, MAPPING, 'file', 100)).map((s) => s.naturalKeyHash).sort(),
        keys: [...(await reader.getAllNaturalKeyHashes(TENANT, MAPPING, 'file'))].sort(),
      };
    });
    const keys = belongs.map((status) => fileNaturalKeyHash(status)).sort();
    expect(read).toEqual({ count: belongs.length, bytes: belongs.length * 10, samples: keys, keys });
  });
});

describe('the check, after its owner had two copies removed', () => {
  const FILES = ['post/letter-1.txt', 'post/letter-2.txt', 'post/letter-3.txt', 'archief/letter-2.txt'];

  /** The new account, holding these files as they were copied. */
  const holding = (paths: readonly string[]): TargetReindexer =>
    ({
      async *listEntries() {
        for (const path of paths) yield { naturalKey: path, targetId: `t/${path}`, mailboxId: path };
      },
      contentHashFor: async (entry: { naturalKey: string }) => `bytes of ${entry.naturalKey.split('/').at(-1)}`,
    }) as unknown as TargetReindexer;

  const check = (there: readonly string[]) =>
    withTenant(driver, TENANT, async (db) =>
      runVerification(
        createRealVerificationDeps({
          tenantId: TENANT,
          mappingId: MAPPING,
          config: {
            checksumSamplePercentage: 100,
            minSampleSize: 10,
            maxSampleSize: 100,
            requiredMatchPercentage: 0.99,
            maxDiscrepancyPercentage: 0.01,
            verifyMail: false,
            verifyCalendar: false,
            verifyContacts: false,
            verifyFiles: true,
            verifyTasks: false,
          },
          verificationReader: createLedgerVerificationReader({ db }),
          targetReindexers: { files: holding(there) },
        }),
      ),
    );

  beforeEach(async () => {
    for (const path of FILES) await put(path);
    // letter-2 moved to `archief`, and its owner had the old copy removed. letter-3 was deleted, here too.
    const [, moved, deleted, arrived] = FILES.map((path) => fileNaturalKeyHash(path));
    await ledger((l) => l.recordMove(TENANT, MAPPING, 'file', moved!, 'archief', arrived!));
    expect(await ledger((l) => l.applyRelocation(TENANT, MAPPING, 'file', moved!))).toBeTruthy();
    await ledger((l) => l.recordReportedDeletion(TENANT, MAPPING, 'file', deleted!));
    expect(await ledger((l) => l.applyDeletion(TENANT, MAPPING, 'file', deleted!))).toBeTruthy();
  });

  it('passes, and counts what is there', async () => {
    const report = await check(['post/letter-1.txt', 'archief/letter-2.txt']);
    expect(report.files).toMatchObject({ status: 'PASS', sourceCount: 2, targetCount: 2, matchedCount: 2, missingOnTarget: 0, extraOnTarget: 0 });
    expect(report.canProceedToCutover).toBe(true);
  });

  it('still misses a copy that nobody had removed', async () => {
    const report = await check(['archief/letter-2.txt']);
    expect(report.files).toMatchObject({ status: 'FAIL', sourceCount: 2, matchedCount: 1, missingOnTarget: 1 });
    expect(report.canProceedToCutover).toBe(false);
  });
});

describe('a new file under the name of one that moved away (0058 T17)', () => {
  it('has a row that says nothing of the one before it, and any other row keeps what it says', async () => {
    const [name, went, elsewhere] = ['post/a.txt', 'archief/a.txt', 'post/c.txt'].map((path) => fileNaturalKeyHash(path));
    for (const path of ['post/a.txt', 'archief/a.txt', 'post/c.txt']) await put(path);
    const row = async (key: string) => (await ledger((l) => l.find(TENANT, MAPPING, 'file', key)))!;
    await ledger((l) => l.recordMove(TENANT, MAPPING, 'file', name!, 'archief', went!));
    expect(await ledger((l) => l.applyRelocation(TENANT, MAPPING, 'file', name!))).toBe(true);

    const before = await row(name!);
    expect(before).toMatchObject({ status: 'tombstoned', movedToNaturalKeyHash: went, deletionAppliedAt: expect.anything() });
    await ledger((l) => l.recordUpdate({ ...before, contentHash: 'other bytes', status: 'copied' }));
    const now = await row(name!);
    expect(now).toMatchObject({ status: 'copied', contentHash: 'other bytes' });
    for (const said of ['movedToCollection', 'movedToNaturalKeyHash', 'deletionReportedAt', 'deletionTrashedAt', 'deletionAppliedAt', 'deletionAcknowledgedAt'] as const) {
      expect(now[said], said).toBeUndefined();
    }
    expect(await ledger((l) => l.listMoves(TENANT, MAPPING, 'file'))).toEqual([]);
    // So it can be told of itself.
    await ledger((l) => l.recordMove(TENANT, MAPPING, 'file', name!, 'post', elsewhere!));
    expect(await ledger((l) => l.listMoves(TENANT, MAPPING, 'file'))).toMatchObject([{ naturalKeyHash: name, toNaturalKeyHash: elsewhere }]);
    expect((await ledger((l) => l.listMoves(TENANT, MAPPING, 'file')))[0]!.acknowledgedAt).toBeUndefined();

    // A copy that is written over keeps the move that its owner has still to answer.
    await ledger((l) => l.recordUpdate({ ...now, contentHash: 'newer bytes', status: 'updated' }));
    expect(await row(name!)).toMatchObject({ status: 'updated', movedToNaturalKeyHash: elsewhere });
  });

  it('has a row of its own where the one of that name was removed on its owner’s word, and that one stays on record as what it is (0058 T26)', async () => {
    const name = fileNaturalKeyHash('post/d.txt');
    const aside = removedFileKeyHash(name, 'id:1');
    const at = async (key: string) => ledger((l) => l.find(TENANT, MAPPING, 'file', key));
    const removedKeys = () => ledger((l) => l.removedKeys(TENANT, MAPPING, 'file'));
    await put('post/d.txt');
    await ledger((l) => l.recordSourceRef(TENANT, MAPPING, 'file', name, 'id:1'));
    await ledger((l) => l.recordTrashedDeletion(TENANT, MAPPING, 'file', name));
    expect(await removedKeys(), 'nothing was removed yet').not.toContain(name);
    expect(await ledger((l) => l.applyDeletion(TENANT, MAPPING, 'file', name))).toBe(true);
    expect(await removedKeys()).toContain(name);

    // Another file has the name.
    expect(await ledger((l) => l.renameItem(TENANT, MAPPING, 'file', name, { naturalKeyHash: aside, placeOf: null }))).toBe(true);
    expect(await at(name)).toBeUndefined();
    const was = { status: 'tombstoned', sourceRef: 'id:1', deletionTrashedAt: expect.anything(), deletionAppliedAt: expect.anything(), deletionAcknowledgedAt: expect.anything() };
    expect(await at(aside)).toMatchObject(was);
    expect(await removedKeys()).toContain(aside);
    expect(await ledger((l) => l.findBySourceRef(TENANT, MAPPING, 'file', 'id:1'))).toMatchObject({ naturalKeyHash: aside });

    // And that one can be thrown away, and asked about by itself.
    await put('post/d.txt');
    await ledger((l) => l.recordSourceRef(TENANT, MAPPING, 'file', name, 'id:2'));
    await ledger((l) => l.recordTrashedDeletion(TENANT, MAPPING, 'file', name));
    const asked = (await ledger((l) => l.listDeletions(TENANT, MAPPING, 'file'))).filter((one) => one.acknowledgedAt === undefined);
    expect(asked).toMatchObject([{ naturalKeyHash: name, evidence: 'trashed' }]);
    expect(await ledger((l) => l.applyDeletion(TENANT, MAPPING, 'file', name))).toBe(true);
    expect(await at(aside)).toMatchObject(was);
    expect(await removedKeys()).toEqual(expect.arrayContaining([name, aside]));
  });

  it('and of what moved, only a file that is not where it was told to have gone is among what was removed on its owner’s word', async () => {
    const at = (path: string) => fileNaturalKeyHash(path);
    const gone = async (name: string, by: 'move' | 'deletion', { itself }: { itself: boolean }) => {
      for (const path of [`post/${name}`, `archief/${name}`]) await put(path);
      await ledger(async (l) => {
        await l.recordSourceRef(TENANT, MAPPING, 'file', at(`post/${name}`), 'id:1');
        // A copy of it, with a number of its own, or the file itself.
        await l.recordSourceRef(TENANT, MAPPING, 'file', at(`archief/${name}`), itself ? 'id:1' : 'id:2');
        await l.recordTrashedDeletion(TENANT, MAPPING, 'file', at(`post/${name}`));
        await l.recordMove(TENANT, MAPPING, 'file', at(`post/${name}`), 'archief', at(`archief/${name}`));
      });
      expect(await ledger((l) => (by === 'move' ? l.applyRelocation(TENANT, MAPPING, 'file', at(`post/${name}`)) : l.applyDeletion(TENANT, MAPPING, 'file', at(`post/${name}`))))).toBe(true);
      const removed = await ledger((l) => l.removedKeys(TENANT, MAPPING, 'file'));
      expect(await ledger((l) => l.find(TENANT, MAPPING, 'file', at(`post/${name}`)))).toMatchObject({ status: 'tombstoned', movedToNaturalKeyHash: at(`archief/${name}`) });
      return removed.includes(at(`post/${name}`));
    };
    expect(await gone('e.txt', 'move', { itself: true })).toBe(false);
    expect(await gone('f.txt', 'move', { itself: false })).toBe(false);
    expect(await gone('g.txt', 'deletion', { itself: true })).toBe(false);
    expect(await gone('h.txt', 'deletion', { itself: false })).toBe(true);
    // Where it went, it was removed as well.
    await ledger((l) => l.recordTrashedDeletion(TENANT, MAPPING, 'file', at('archief/g.txt')));
    expect(await ledger((l) => l.applyDeletion(TENANT, MAPPING, 'file', at('archief/g.txt')))).toBe(true);
    expect(await ledger((l) => l.removedKeys(TENANT, MAPPING, 'file'))).toEqual(expect.arrayContaining([at('post/g.txt'), at('archief/g.txt')]));
  });

  it('and so has a file where its owner chose to migrate without the one of that name, which stays on record as that (0058 T28)', async () => {
    const name = fileNaturalKeyHash('post/big.zip');
    const aside = removedFileKeyHash(name, 'id:1');
    const at = async (key: string) => ledger((l) => l.find(TENANT, MAPPING, 'file', key));
    const leftBehind = () => ledger((l) => l.leftBehindFiles(TENANT, MAPPING, 'file'));
    const big = { naturalKey: 'post/big.zip' };
    const failed = (number: string, targetId = '') =>
      ledger((l) =>
        l.recordFailure(
          { tenantId: TENANT, mappingId: MAPPING, itemType: 'file', naturalKeyHash: name, naturalKey: 'post/big.zip', sourceRef: number, contentHash: '', targetId, createdAt: '2027-01-02T00:00:00Z', sizeBytes: 0, status: 'failed', collection: 'post' },
          'PUT failed with status 413',
        ),
      );
    await failed('id:1');
    expect(await leftBehind(), 'nobody chose anything yet').toEqual([]);
    expect(await ledger((l) => l.resolveFailure(TENANT, MAPPING, name, 'accept'))).toBe(true);
    expect(await leftBehind()).toEqual([{ ...big, naturalKeyHash: name, sourceRef: 'id:1' }]);

    /** What each count and each list says of what was left behind. */
    const said = () =>
      withTenant(driver, TENANT, async (db) => {
        const l = new PgLedger(db);
        const big = (names: ReadonlyArray<string | null | undefined>) => names.filter((name) => name?.includes('big')).sort();
        return {
          counted: (await l.countLeftBehindByDomain(TENANT, MAPPING)).file ?? 0,
          atTheCheck: await createLedgerVerificationReader({ db }).countLeftBehind(TENANT, MAPPING, 'file'),
          inTheMail: (await readFirstCopyCounts(db, TENANT, MAPPING)).file?.notCopied ?? 0,
          inTheReport: big((await l.listNotCopied(TENANT, MAPPING, { statuses: ['left_behind'], perReason: 9 })).flatMap(({ items }) => items.map(({ displayName }) => displayName))),
          onTheList: big((await new ConfirmationStore(db).rowsFor({ tenantId: TENANT, mappingId: MAPPING })).map(({ naturalKey }) => naturalKey)),
        };
      });
    const itAlone = { counted: 1, atTheCheck: 1, inTheMail: 1, inTheReport: ['big.zip'], onTheList: ['post/big.zip'] };
    expect(await said()).toEqual(itAlone);

    // Another file has the name.
    expect(await ledger((l) => l.renameItem(TENANT, MAPPING, 'file', name, { naturalKeyHash: aside, placeOf: null, gaveWayTo: name }))).toBe(true);
    expect(await at(name)).toBeUndefined();
    expect(await at(aside)).toMatchObject({ status: 'left_behind', sourceRef: 'id:1', naturalKey: 'post/big.zip', lastError: 'PUT failed with status 413', supersededByNaturalKeyHash: name });
    const first = { naturalKeyHash: aside, sourceRef: 'id:1' };
    expect(await leftBehind()).toEqual([{ ...big, ...first, supersededByNaturalKeyHash: name }]);
    expect(await said(), 'nothing is said of it then').toEqual({ counted: 0, atTheCheck: 0, inTheMail: 0, inTheReport: [], onTheList: [] });

    // It can be refused, and be chosen to do without, by itself.
    await failed('id:2');
    expect(await ledger((l) => l.listFailures(TENANT, MAPPING, 'file'))).toMatchObject([{ naturalKeyHash: name, attempts: 1 }]);
    expect(await ledger((l) => l.resolveFailure(TENANT, MAPPING, name, 'accept'))).toBe(true);
    const second = { ...big, naturalKeyHash: name, sourceRef: 'id:2' };
    expect(await leftBehind()).toEqual(expect.arrayContaining([{ ...big, ...first, supersededByNaturalKeyHash: name }, second]));
    expect(await said(), 'one of the two has the name').toEqual(itAlone);

    // And the first is met under a name of its own: then it is said of that one too, and the key that it is known by is the same.
    const now = { naturalKeyHash: aside, naturalKey: 'post/a big one.zip', placeOf: null, gaveWayTo: null };
    expect(await ledger((l) => l.renameItem(TENANT, MAPPING, 'file', aside, now))).toBe(true);
    expect(await leftBehind()).toEqual(expect.arrayContaining([{ naturalKey: 'post/a big one.zip', ...first }, second]));
    expect(await said()).toEqual({ counted: 2, atTheCheck: 2, inTheMail: 2, inTheReport: ['a big one.zip', 'big.zip'], onTheList: ['post/a big one.zip', 'post/big.zip'] });
  });

  it('of two rows without a copy, the try counts that was made last, and not what was chosen before it (0058 T28)', async () => {
    const row = (path: string) => ({ tenantId: TENANT, mappingId: MAPPING, itemType: 'file' as const, naturalKeyHash: fileNaturalKeyHash(path), naturalKey: path, sourceRef: 'id:7', contentHash: '', targetId: '', createdAt: '2027-01-02T00:00:00Z', sizeBytes: 0, status: 'failed' as const, collection: 'post' });
    const byItsNumber = () => ledger((l) => l.findBySourceRef(TENANT, MAPPING, 'file', 'id:7'));
    await ledger((l) => l.recordFailure(row('post/a:b.zip'), '400'));
    expect(await ledger((l) => l.resolveFailure(TENANT, MAPPING, fileNaturalKeyHash('post/a:b.zip'), 'accept'))).toBe(true);
    expect(await byItsNumber()).toMatchObject({ status: 'left_behind' });
    await ledger((l) => l.recordFailure(row('post/a;b.zip'), '400'));
    expect(await byItsNumber()).toMatchObject({ status: 'failed', naturalKey: 'post/a;b.zip' });
  });

  it('but not where an earlier copy of what they migrate without is there: that one has the name', async () => {
    const name = fileNaturalKeyHash('post/changed.txt');
    await put('post/changed.txt');
    const was = (await ledger((l) => l.find(TENANT, MAPPING, 'file', name)))!;
    await ledger((l) => l.recordFailure(was, '503'));
    expect(await ledger((l) => l.resolveFailure(TENANT, MAPPING, name, 'accept'))).toBe(true);
    const row = (await ledger((l) => l.find(TENANT, MAPPING, 'file', name)))!;
    expect(row).toMatchObject({ status: 'left_behind', targetId: was.targetId });
    expect((await ledger((l) => l.leftBehindFiles(TENANT, MAPPING, 'file'))).map(({ naturalKeyHash }) => naturalKeyHash)).not.toContain(name);
  });

  it('has no copy when its first try failed, and any other row that failed keeps the one it has', async () => {
    const [name, went] = ['post/b.txt', 'archief/b.txt'].map((path) => fileNaturalKeyHash(path));
    for (const path of ['post/b.txt', 'archief/b.txt']) await put(path);
    const row = async (key: string) => (await ledger((l) => l.find(TENANT, MAPPING, 'file', key)))!;
    const first = await row(name!);
    expect(first.targetId, 'or this says nothing').not.toBe('');
    // One that could not be written over: its copy is there all the same.
    expect(await ledger((l) => l.recordFailure(first, '503'))).toMatchObject({ status: 'failed', targetId: first.targetId, contentHash: first.contentHash });
    await ledger((l) => l.recordUpdate({ ...first, status: 'copied', targetVersion: 't1', sourceVersion: 'v1' }));

    await ledger((l) => l.recordMove(TENANT, MAPPING, 'file', name!, 'archief', went!));
    expect(await ledger((l) => l.applyRelocation(TENANT, MAPPING, 'file', name!))).toBe(true);
    const failed = await ledger((l) => l.recordFailure({ ...first, targetId: '', contentHash: '' }, '503'));
    expect(failed).toMatchObject({ status: 'failed', targetId: '', contentHash: '' });
    for (const said of ['targetVersion', 'sourceVersion', 'movedToCollection', 'movedToNaturalKeyHash', 'deletionAppliedAt'] as const) {
      expect(failed[said], said).toBeUndefined();
    }
  });
});
