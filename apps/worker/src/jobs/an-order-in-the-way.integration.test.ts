// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A JOB THAT WAS QUEUED BEFORE SOMEBODY HAD THE MIGRATION START OVER (workplan 0190 T5), on a real PostgreSQL, as the role a job has.
 *
 * The doors refuse a press while an order stands. What was pressed before it still comes, and a read-back goes on in parts by itself. Each job
 * that changes the new account, or says something of a migration, is run here with an order standing: it does nothing, and says so where
 * its own answer is read. And the two that say *complete* are run with an order that came, and ended, while they read.
 *
 * UUID family: 0190a503-e29b-41d4-a716-44665544xxxx.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { PgCursorStore, createPgDb, tenantCutoverStore } from '@openmig/ledger';
import { START_OVER_STANDS, asMappingId, asTenantId, orderStartOver, stopStartOver } from '@openmig/shared';
import { asAppUser, asSystemRole, NOTHING_ASKED } from '../../../../packages/testing/src/managed-job.ts';
import { applyOneItem, type ApplyJob } from './apply-one-item.ts';
import { orderNow, orderSince } from './an-order-in-the-way.ts';
import { CutoverGateFailed, prepareCutover, type CutoverPreparationDeps } from './run-cutover.ts';

const stand = vi.hoisted(() => ({ whileItReads: undefined as undefined | (() => Promise<void>), scans: 0 }));
vi.mock('@openmig/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/core')>()),
  // The check, which would read two accounts: here it finds all well, after whatever happens while it reads.
  runVerification: async () => {
    stand.scans += 1;
    await stand.whileItReads?.();
    return { overallStatus: 'PASS', score: 1, totalDiscrepancies: 0 };
  },
}));
vi.mock('@openmig/orchestration/build-reindexers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/build-reindexers')>()),
  buildTargetReindexers: async () => ({ reindexers: {}, close: async () => undefined }),
}));

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const P = '0190a503-e29b-41d4-a716-4466554400';
const [TENANT, MAPPING, RECEIPT, SCAN] = [`${P}01`, `${P}31`, `${P}41`, `${P}51`];
const KEY = 'a'.repeat(64);
const NOW = new Date('2027-01-02T10:00:00.000Z');

let owner: Pool;
let worker: Pool;
let db: ReturnType<typeof createPgDb>;
const of = () => ({ cursors: new PgCursorStore(db), tenantId: asTenantId(TENANT), mappingId: asMappingId(MAPPING) });
const order = () => orderStartOver(of(), { kinds: ['email'] }, NOW);
const forget = () => owner.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
const one = async <R>(sql: string, id: string): Promise<R> => (await owner.query(sql, [id])).rows[0] as R;
const receipt = () => one<{ state: string; code: string | null; reason: string | null }>('SELECT state, code, reason FROM apply_receipt WHERE id = $1', RECEIPT);

beforeAll(async () => {
  owner = new Pool({ connectionString: PG, max: 2 });
  worker = new Pool({ connectionString: asAppUser(PG), max: 2 });
  db = createPgDb(PG);
  vi.stubEnv('APP_DATABASE_URL', asAppUser(PG));
  vi.stubEnv('SYSTEM_DATABASE_URL', asSystemRole(PG));
}, 120_000);

beforeEach(async () => {
  Object.assign(stand, { whileItReads: undefined, scans: 0 });
  await forget();
  await owner.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'over again', 'active')`, [TENANT]);
  await owner.query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, status) VALUES ($1, $2, 'source', 'imap', 'mail', 'connected')`, [`${P}11`, TENANT]);
  await owner.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [`${P}21`, TENANT, `${P}11`]);
  await owner.query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, name, status) VALUES ($1, $2, $3, 'over again', 'paused')`, [MAPPING, TENANT, `${P}21`]);
  await owner.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [TENANT, MAPPING]);
  await owner.query(`INSERT INTO apply_receipt (id, tenant_id, mapping_id, natural_key_hash, action, state) VALUES ($1, $2, $3, $4, 'deletion', 'queued')`, [RECEIPT, TENANT, MAPPING, KEY]);
  await owner.query(`INSERT INTO verification_run (id, tenant_id, mapping_id, state) VALUES ($1, $2, $3, 'running')`, [SCAN, TENANT, MAPPING]);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  if (owner) {
    await forget();
    await owner.end();
  }
  await worker?.end();
  await db?.$pool.end();
});

describe('whether an order is in the way', () => {
  it('while it stands, and for a job that began before it also once it ended', async () => {
    expect(await orderNow(worker, TENANT, MAPPING)).toEqual({ stands: false });
    const since = await orderSince(worker, TENANT, MAPPING);
    expect(await since()).toBe(false);
    await order();
    expect([(await orderNow(worker, TENANT, MAPPING)).stands, await since()]).toEqual([true, true]);
    await stopStartOver(of(), NOW);
    expect([(await orderNow(worker, TENANT, MAPPING)).stands, await since()]).toEqual([false, true]);
    expect(await (await orderSince(worker, TENANT, MAPPING))(), 'and not for one that begins after it').toBe(false);
  });
});

describe('a deletion or a move that somebody applied before it', () => {
  const JOB: ApplyJob = { name: 'run-apply-deletion', action: 'deletion', apply: () => Promise.reject(new Error('asked for a removal beside the order')), removed: () => '', doing: 'removing the copy' };
  const payload = { tenantId: TENANT, mappingId: MAPPING, naturalKeyHash: KEY, receiptId: RECEIPT };

  it('is refused on its receipt, in the words of the doors', async () => {
    await order();
    expect(await applyOneItem(JOB, worker, payload, 1)).toEqual({ receiptId: RECEIPT, applied: false, code: 'starting_over' });
    expect(await receipt()).toEqual({ state: 'refused', code: 'starting_over', reason: START_OVER_STANDS.message });
  });

  it('keeps that it is not known where an earlier try had sent the removal', async () => {
    await owner.query(`UPDATE apply_receipt SET code = 'removal_sent' WHERE id = $1`, [RECEIPT]);
    await order();
    await applyOneItem(JOB, worker, payload, 2);
    expect(await receipt()).toMatchObject({ state: 'failed', code: 'removal_sent' });
  });
});

describe('a check before the switch', () => {
  const check = async () => (await import('./run-verification.ts')).verifyForTheOwner(worker, { tenantId: TENANT, mappingId: MAPPING, runId: SCAN });
  const landed = () => one<{ state: string; report: unknown; error: string | null }>('SELECT state, report, error FROM verification_run WHERE id = $1', SCAN);

  it('lands as done where nothing is in the way, so the cases below mean something', async () => {
    await check();
    expect(await landed()).toMatchObject({ state: 'done', error: null });
  });
  it('reads nothing while an order stands, and says why', async () => {
    await order();
    await expect(check()).rejects.toMatchObject({ name: 'RunNotRetried' });
    expect([stand.scans, await landed()]).toEqual([0, { state: 'failed', report: null, error: START_OVER_STANDS.message }]);
  });
  it('says nothing of an account that was emptied while it read, though the order has ended', async () => {
    stand.whileItReads = async () => {
      await order();
      await stopStartOver(of(), NOW);
    };
    await expect(check()).rejects.toMatchObject({ name: 'RunNotRetried' });
    expect(await landed()).toMatchObject({ state: 'failed', report: null });
  });
});

describe('a read-back, or the next part of one', () => {
  it.each([undefined, 'the-part-before'])('reads nothing, opens no run and asks for no next part (%s)', async (readBackId) => {
    await order();
    const { runConfirmationRun } = await import('./run-confirmation.ts');
    expect(await runConfirmationRun({ tenantId: TENANT, mappingId: MAPPING, ...(readBackId ? { readBackId } : {}) }, NOTHING_ASKED as never)).toEqual({ started: false, reason: 'starting_over' });
    expect(await one('SELECT count(*)::int AS n FROM run WHERE mapping_id = $1', MAPPING)).toEqual({ n: 0 });
  });
});

describe('a switch that is being prepared, and a rollback', () => {
  it('the preparation is refused, and makes no ledger', async () => {
    await order();
    const { runCutoverRun } = await import('./run-cutover.ts');
    await expect(runCutoverRun({ tenantId: TENANT, mappingId: MAPPING, options: { skipFinalSync: true, skipVerification: true } }, NOTHING_ASKED as never)).rejects.toMatchObject({ name: 'RunNotRetried' });
    expect(await one('SELECT count(*)::int AS n FROM cutover_state WHERE mapping_id = $1', MAPPING)).toEqual({ n: 0 });
  });

  it('is not ready where an order came while it read', async () => {
    const moves: string[] = [];
    let came = false;
    const deps: CutoverPreparationDeps = {
      tenantId: TENANT,
      mappingId: MAPPING,
      log: () => undefined,
      startedOver: async () => came,
      runGate: async () => {
        came = true;
        return { overallStatus: 'PASS', score: 1, totalDiscrepancies: 0, canProceedToCutover: true, recommendations: [] } as never;
      },
      cutoverStore: {
        loadLedgers: async () => [],
        loadCutoverState: async () => undefined,
        initializeCutover: async () => undefined,
        getEventHistory: async () => [],
        transitionState: async (_t: unknown, _m: unknown, to: string) => void moves.push(to),
      } as never,
    };
    await expect(prepareCutover(deps)).rejects.toThrow(CutoverGateFailed);
    expect(moves).toEqual([]);
  });

  it('a rollback leaves the migration as it is', async () => {
    const ledger = tenantCutoverStore(worker, asTenantId(TENANT));
    await ledger.initializeCutover({ tenantId: asTenantId(TENANT), mappingId: asMappingId(MAPPING), startedBy: 'a test' });
    for (const to of ['READY_FOR_CUTOVER', 'APPROVED', 'CUTOVER_IN_PROGRESS', 'GRACE_PERIOD'] as const) await ledger.transitionState(asTenantId(TENANT), asMappingId(MAPPING), to, {});
    await owner.query(`UPDATE mailbox_mapping SET status = 'cutover' WHERE id = $1`, [MAPPING]);
    await order();
    const { runRollbackRun } = await import('./run-rollback.ts');
    const back = () => runRollbackRun({ tenantId: TENANT, mappingId: MAPPING, reason: 'try', options: { restoreDns: false, notifyUsers: false } }, NOTHING_ASKED as never);
    const state = async () => (await ledger.loadCutoverState(asTenantId(TENANT), asMappingId(MAPPING)))?.currentState;
    await expect(back()).rejects.toThrow();
    expect(await state()).toBe('GRACE_PERIOD');
    expect(await one('SELECT status FROM mailbox_mapping WHERE id = $1', MAPPING)).toEqual({ status: 'cutover' });
    await stopStartOver(of(), NOW);
    await back();
    expect(await state()).toBe('ROLLED_BACK');
  });
});
