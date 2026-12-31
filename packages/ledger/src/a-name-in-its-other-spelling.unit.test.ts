// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FILE'S NAME IN ITS OTHER SPELLING (0058 T14, 2026-12-31).
 *
 * An accent may be written in two ways: `é` as one sign, or an `e` with the accent after
 * it. They look the same and are the same to anybody who reads them. A Mac writes the
 * second in the name of a file, and Google Drive and Dropbox hand it over so. A Nextcloud
 * keeps the first, whatever it is given. So of a Drive filled from a Mac each file with
 * an accent in its name went over, with the right bytes, and the check said that it was
 * missing, and that there was one too many. Somebody with a folder *Financiën* could not
 * finish. A real Nextcloud showed it (`files-as-people-name-them`, in orchestration).
 *
 * Here the check runs on the real schema, over what a pass writes down.
 *
 * UUID family 00580014-e29b-41d4-a716-4466554402XX.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRealVerificationDeps, runVerification } from '@openmig/core';
import { fileNaturalKeyHash } from '@openmig/shared';
import type { LedgerRecord, MappingId, TargetReindexer, TenantId } from '@openmig/shared';
import { createLedgerVerificationReader, pgliteDriver, PgLedger, runMigrations, withTenant } from './index.ts';
import type { LedgerDriver } from './index.ts';

const P = '00580014-e29b-41d4-a716-4466554402';
const TENANT = `${P}01` as TenantId;
const MAPPING = `${P}31` as MappingId;

let driver: LedgerDriver;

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
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'spelling']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','webdav','w','{}'::jsonb,'connected')`,
    [`${P}11`, TENANT],
  );
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@example.invalid')`, [
    `${P}21`,
    TENANT,
    `${P}11`,
  ]);
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [MAPPING, TENANT, `${P}21`]);
  // 120s: a PGlite cluster and the full migration chain, which a loaded runner has taken past 10s.
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  await sql('DELETE FROM item WHERE mapping_id = $1', [MAPPING]);
});

/** As a pass writes a file down: by the name it was read under. */
const copied = (path: string, more: Partial<LedgerRecord> = {}) =>
  withTenant(driver, TENANT, async (db) =>
    new PgLedger(db).recordIfAbsent({
      tenantId: TENANT,
      mappingId: MAPPING,
      itemType: 'file',
      naturalKeyHash: fileNaturalKeyHash(path),
      naturalKey: path,
      contentHash: `bytes of ${path.normalize('NFC')}`,
      targetId: path,
      createdAt: '2026-12-31T00:00:00Z',
      sizeBytes: 10,
      status: 'copied',
      collection: path.split('/').slice(0, -1).join('/') || '/',
      ...more,
    } satisfies LedgerRecord),
  );

/** The check's part about files, against a new account that lists these names. */
async function checked(listed: readonly string[]) {
  const holding = {
    async *listEntries() {
      for (const path of listed) yield { naturalKey: path, targetId: path, mailboxId: '', sizeBytes: 10 };
    },
    contentHashFor: async (entry: { naturalKey: string }) => `bytes of ${entry.naturalKey.normalize('NFC')}`,
  } as unknown as TargetReindexer;
  const { files } = await withTenant(driver, TENANT, async (db) =>
    runVerification(
      createRealVerificationDeps({
        tenantId: TENANT,
        mappingId: MAPPING,
        config: {
          checksumSamplePercentage: 100,
          minSampleSize: 100,
          maxSampleSize: 100,
          requiredMatchPercentage: 1,
          maxDiscrepancyPercentage: 0,
          verifyMail: false,
          verifyCalendar: false,
          verifyContacts: false,
          verifyFiles: true,
          verifyTasks: false,
        },
        verificationReader: createLedgerVerificationReader({ db }),
        targetReindexers: { files: holding },
      }),
    ),
  );
  const { status, sourceCount, targetCount, missingOnTarget, extraOnTarget, checksumMatches, totalBytesTarget } = files;
  return { status, sourceCount, targetCount, missingOnTarget, extraOnTarget, checksumMatches, totalBytesTarget };
}
const ALL_FOUND = (count: number) => ({
  status: 'PASS',
  sourceCount: count,
  targetCount: count,
  missingOnTarget: 0,
  extraOnTarget: 0,
  checksumMatches: count,
  totalBytesTarget: 10 * count,
});

const [asOne, asTwo] = [(name: string) => name.normalize('NFC'), (name: string) => name.normalize('NFD')];
const NAMES = ['Financiën 2026.xlsx', 'Reünie/foto’s van René.jpg', 'Île/Über.txt', 'gewoon.txt', '日本語/ガ.txt'];

describe('a name with an accent, in the check', () => {
  it('is found when a Mac wrote it in two signs and the new account keeps it in one', async () => {
    expect(NAMES.map(asTwo).filter((name) => name !== asOne(name)), 'or this says nothing').toHaveLength(4);
    for (const name of NAMES) await copied(asTwo(name));
    expect(await checked(NAMES.map(asOne))).toEqual(ALL_FOUND(NAMES.length));
  });

  it('is found the other way about', async () => {
    for (const name of NAMES) await copied(asOne(name));
    expect(await checked(NAMES.map(asTwo))).toEqual(ALL_FOUND(NAMES.length));
  });

  it('is found when the folder is in the one and the file in the other', async () => {
    await copied(`${asTwo('Reünie')}/${asOne('René.jpg')}`);
    expect(await checked([asOne('Reünie/René.jpg')])).toEqual(ALL_FOUND(1));
  });

  it('is one of two when the old account has both, for the new one can hold one', async () => {
    await copied(asOne('René.jpg'));
    await copied(asTwo('René.jpg'));
    expect(await checked([asOne('René.jpg')])).toMatchObject({ status: 'FAIL', sourceCount: 2, targetCount: 1, missingOnTarget: 1, extraOnTarget: 0 });
  });

  it('is missing when it is not there in either, and another is still another', async () => {
    await copied(asTwo('René.jpg'));
    await copied(asTwo('Renée.jpg'));
    expect(await checked([asOne('René.jpg'), 'Rene.jpg'])).toMatchObject({ status: 'FAIL', targetCount: 1, missingOnTarget: 1, extraOnTarget: 1 });
  });

  it('is looked for among the copies that belong there, and not among those left behind', async () => {
    await copied('gewoon.txt');
    await copied(asTwo('René.jpg'));
    await sql(`UPDATE item SET status = 'left_behind' WHERE mapping_id = $1 AND natural_key <> 'gewoon.txt'`, [MAPPING]);
    expect(await checked(['gewoon.txt', asOne('René.jpg')])).toMatchObject({ sourceCount: 1, targetCount: 1, missingOnTarget: 0, extraOnTarget: 1 });
  });
});
