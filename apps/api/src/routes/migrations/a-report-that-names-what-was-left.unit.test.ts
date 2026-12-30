// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT SOMEBODY LEFT BEHIND, IN THE REPORT, FROM THE PRESS TO THE PAGE (2026-12-30).
 *
 * *Migrate without it* takes an item off the queue of failures. The report counted
 * it from then on and named nothing, while the mail of a finished migration
 * says that the report names each one and why. Here the real doors, one after
 * the other, over a real in-process ledger:
 *
 *  1. an item left behind on the page of failures is off that page, and in the
 *     report by its name, its folder and the reason, in the JSON the page
 *     draws and in the document that is handed over;
 *  2. one that still fails is in neither place of the report while the
 *     migration runs, and named once it was finished over it;
 *  3. what a server sent is in our words there too (0136 T3), as in the queue;
 *  4. of an account the person connected themselves the report says why and
 *     how many, and none of the names (ADR-0035 decision 5).
 *
 * PGlite as `app_user`, the real routes with only `authenticate` stubbed. UUID
 * family 0110f600-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { PgLedger, pgliteDriver, runMigrations, withTenant } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import type { CompletionReport, FailureCategory, MappingId, TenantId } from '@openmig/shared';
import { NOT_AN_ERROR_DOCUMENT } from '../../failure-answer.ts';

const P = '0110f600-e29b-41d4-a716-4466554400';
const TENANT = `${P}01` as TenantId;
const CONN = `${P}11`;
const BOX = `${P}21`;
/** The organisation's own account. */
const OURS = `${P}31` as MappingId;
/** One the person being migrated connected through their link. */
const THEIRS = `${P}32` as MappingId;

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'pat', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: migrationRoutes } = await import('./index.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);

async function sql(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
}

/** One file of `mapping` that failed for `because`, and waits for somebody to decide. */
async function failed(mapping: MappingId, path: string, because: FailureCategory, said: string): Promise<string> {
  const hash = `hash-${mapping.slice(-2)}-${path.replace(/\W/g, '-')}`;
  await withTenant(driver, TENANT, (db) =>
    new PgLedger(db).recordFailure(
      {
        tenantId: TENANT,
        mappingId: mapping,
        itemType: 'file',
        naturalKeyHash: hash,
        naturalKey: path,
        contentHash: '',
        targetId: '',
        createdAt: new Date().toISOString(),
        collection: path.split('/').slice(0, -1).join('/'),
        status: 'failed',
      },
      said,
      { category: because, park: true },
    ),
  );
  return hash;
}

const leaveBehind = (mapping: string, hash: string) => request(app).post(`/api/migrations/${mapping}/failures/${hash}/accept`).send({});
const waiting = async (mapping: string): Promise<Array<{ displayName?: string }>> =>
  (await request(app).get(`/api/migrations/${mapping}/failures`)).body[mapping].needsDecision;
async function read(mapping: string): Promise<{ report: CompletionReport; markdown: string; text: string }> {
  const res = await request(app).get(`/api/migrations/${mapping}/completion-report`);
  expect(res.status).toBe(200);
  return { ...res.body, text: res.text };
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'names']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','webdav','w','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@example.invalid')`, [
    BOX,
    TENANT,
    CONN,
  ]);
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  await sql('DELETE FROM mailbox_mapping WHERE tenant_id = $1', [TENANT]);
  for (const [mapping, secret] of [[OURS, null], [THEIRS, 'secret-of-the-person']] as const) {
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, source_secret_ref) VALUES ($1,$2,$3,'active',$4)`, [
      mapping,
      TENANT,
      BOX,
      secret,
    ]);
    await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'file',true)`, [TENANT, mapping]);
    await sql(`INSERT INTO migration_status (tenant_id, mapping_id, domain, state) VALUES ($1,$2,'file','completed')`, [TENANT, mapping]);
  }
});

describe('what somebody left behind, in the report', () => {
  it('goes from the page of failures into the report, by its name and with the reason (1)', async () => {
    const hash = await failed(OURS, 'Videos/2019/trip.mp4', 'too_large', 'too large for one pass');
    expect((await waiting(OURS)).map((f) => f.displayName)).toEqual(['trip.mp4']);
    expect((await read(OURS)).report.notCopied).toBeUndefined();

    // The press says where to find it from now on, and so it is.
    const pressed = await leaveBehind(OURS, hash);
    expect(pressed.status).toBe(200);
    expect(pressed.body.effect).toMatch(/It stays in the report\.$/);
    expect(pressed.body.effectNl).toMatch(/Het blijft wel in het rapport staan\.$/);
    expect(await waiting(OURS)).toEqual([]);
    const { report, markdown } = await read(OURS);
    expect(report.notCopied).toMatchObject([
      { domain: 'file', category: 'too_large', count: 1, items: [{ name: 'trip.mp4', place: 'Videos/2019' }], why: { nl: 'Te groot om in één keer te kopiëren' } },
    ]);
    expect(report.verdict).toBe('complete_with_items_not_copied');
    expect(markdown).toContain('### file: Too large to copy in one go (1)\n\n- trip.mp4, in Videos/2019\n');
  });

  it('names what still fails once the migration was finished over it, and not before (2)', async () => {
    await failed(OURS, 'Plans/roof.pdf', 'target_refused', 'refused');
    expect((await read(OURS)).text).not.toContain('roof');
    const refused = await request(app).post(`/api/migrations/${OURS}/finish`).send();
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('unresolved_failures');
    expect((await request(app).post(`/api/migrations/${OURS}/finish?force=true`).send()).body).toMatchObject({ status: 'ok', leftUnmigrated: 1 });
    expect((await read(OURS)).report.notCopied).toMatchObject([{ category: 'target_refused', count: 1, items: [{ name: 'roof.pdf', place: 'Plans' }] }]);
  });

  it('says what a server sent in our words there too (3)', async () => {
    const hash = await failed(OURS, 'odd.bin', 'unknown', 'PUT failed for odd.bin with status 418: <html>a page of theirs</html>');
    await leaveBehind(OURS, hash);
    const { report, text } = await read(OURS);
    expect(report.notCopied![0]!.items[0]!.words).toBe(`PUT failed for odd.bin with status 418: ${NOT_AN_ERROR_DOCUMENT}`);
    expect(text).not.toContain('a page of theirs');
  });

  it('gives no name of an account the person connected themselves (4)', async () => {
    const hash = await failed(THEIRS, 'Medical/results.pdf', 'unknown', 'PUT failed for Medical/results.pdf');
    await leaveBehind(THEIRS, hash);
    const { report, markdown, text } = await read(THEIRS);
    expect(report.notCopied).toMatchObject([{ category: 'unknown', count: 1, items: [], namesWithheld: true }]);
    expect(markdown).toContain('Which ones is not said here.');
    for (const theirs of ['Medical', 'results']) expect(text).not.toContain(theirs);
  });
});
