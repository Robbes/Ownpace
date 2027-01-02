// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE OLD COPIES THAT SOMEBODY ORDERED WITH ONE PRESS, IN THE MANAGED PASS (workplan 0058 T31).
 *
 * What is removed and what stays is core's (`all-old-copies-with-one-press` there), and the press is the API's. Here the worker's
 * own run is run, over a real ledger (PGlite), with only the reading of the files and the target stood in: that the order is
 * carried out after the files were read, never after a pass that was told to stop, and that each removal leaves its receipt and
 * the run its line.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PgCursorStore, PgLedger, createPgliteDb, runMigrations, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { asMappingId, asTenantId, oldCopiesOf, orderOldCopies, readOldCopiesOrder, noteOldCopiesGone, stopOldCopies } from '@openmig/shared';
import type { JobRunnerPort, RunContext } from './run-context.ts';

const stand = vi.hoisted(() => ({
  driver: undefined as unknown,
  deps: undefined as undefined | (() => Record<string, unknown>),
  /** What is in the new account when the files were read, and how that ended. */
  read: [] as number[],
  endsBy: {} as Record<string, unknown>,
}));

vi.mock('./task-pools.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./task-pools.ts')>()),
  openTaskPools: () => ({ tenant: stand.driver, end: () => Promise.resolve() }),
}));
vi.mock('@openmig/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/core')>()),
  runFileSync: async (deps: { target: { holds: Map<string, string> } }) => {
    stand.read.push(deps.target.holds.size);
    return { collectionsListed: 1, scanned: 2, created: 0, updated: 0, adopted: 0, skipped: 2, moves: [], deletions: [], ...stand.endsBy };
  },
}));
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
  buildDomainDepsFromMapping: async () => ({ ...stand.deps!(), close: () => Promise.resolve() }),
}));
vi.mock('./the-first-copy-email.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./the-first-copy-email.ts')>()),
  announceFirstCopy: () => Promise.resolve('not_yet'),
}));

// UUID family 0058b310-…, unused elsewhere in the repo.
const P = '0058b310-e29b-41d4-a716-4466554400';
const [TENANT, CONNECTION, MAPPING] = [`${P}01`, `${P}02`, `${P}05`];
const of = { tenantId: asTenantId(TENANT), mappingId: asMappingId(MAPPING) };
const MANY = 30;
const key = (n: number): string => n.toString(16).padStart(64, '0');

const NOTHING_ASKED: JobRunnerPort = {
  name: 'pg-boss',
  enqueue: () => Promise.reject(new Error('a pass enqueues nothing')),
  enqueueAndWait: () => Promise.reject(new Error('a pass waits for nothing')),
  verdict: () => Promise.reject(new Error('a pass asks after no run')),
  cancel: () => Promise.reject(new Error('a pass cancels no run')),
};

let driver: LedgerDriver;
let db: PgDatabase;
let runPass: (payload: unknown, context: RunContext) => Promise<unknown>;
/** What the new account holds, each with its version there. */
const holds = new Map<string, string>();
let stillTheAuthority = true;

async function query<R = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(text, params)).rows;
  } finally {
    conn.release();
  }
}
const aPass = () => runPass({ tenantId: TENANT, mappingId: MAPPING }, { runId: 'run_stand_in', runner: NOTHING_ASKED });
const order = () => readOldCopiesOrder({ cursors: new PgCursorStore(db), ...of });
const receipts = () => query<{ state: string; action: string; kind: string | null }>('SELECT state, action, kind FROM apply_receipt WHERE mapping_id = $1', [MAPPING]);
const lines = async () => (await query<{ message: string }>(`SELECT message FROM run_event WHERE message LIKE 'old copies%' ORDER BY at`)).map(({ message }) => message);
const oldOnes = () => [...holds.keys()].filter((path) => path.startsWith('photos/')).length;

/** As the page does it: count them on the list, and order that many. */
async function press(): Promise<void> {
  const open = (await new PgLedger(db).listMoves(of.tenantId, of.mappingId, 'file')).filter(({ acknowledgedAt }) => acknowledgedAt === undefined);
  const which = oldCopiesOf(open);
  expect(which).toHaveLength(MANY);
  await orderOldCopies({ cursors: new PgCursorStore(db), ...of }, which, new Date());
}

beforeAll(async () => {
  const made = await createPgliteDb({});
  ({ driver, db } = made);
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'old copies in a pass', 'active')`, [TENANT]);
  await query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config) VALUES ($1, $2, 'source', 'dropbox', 'fixture', 'connected', '{}'::jsonb)`, [CONNECTION, TENANT]);
  for (const n of ['3', '4']) {
    await query(`INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address) VALUES ($1, $2, $3, $4, '<mailbox>')`, [`${P}0${n}`, TENANT, CONNECTION, n]);
  }
  await query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, mode) VALUES ($1, $2, $3, $4, 'active', 'mirror')`, [MAPPING, TENANT, `${P}03`, `${P}04`]);
  await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'file', true)`, [TENANT, MAPPING]);
  stand.driver = driver;
  stand.deps = () => ({
    ledger: new PgLedger(db),
    cursors: new PgCursorStore(db),
    stillTheAuthority: async () => stillTheAuthority,
    target: {
      holds,
      hasItem: async (id: string) => holds.has(id),
      keepsNamesApart: async () => true,
      standsAs: async (id: string, recorded?: string) => (!holds.has(id) ? 'gone' : holds.get(id) === recorded ? 'written' : 'changed'),
      removeItem: async (id: string, { expectedTargetVersion }: { expectedTargetVersion?: string } = {}) =>
        holds.get(id) === undefined ? { kind: 'deleted' } : holds.get(id) !== expectedTargetVersion ? { conflicted: true } : (holds.delete(id), { kind: 'binned' }),
    },
  });
  ({ runDeltaSyncRun: runPass } = (await import('./run-delta-sync.ts')) as unknown as { runDeltaSyncRun: typeof runPass });
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  for (const table of ['item', 'cursor', 'apply_receipt', 'run_event', 'run', 'migration_status']) await query(`DELETE FROM ${table}`);
  holds.clear();
  stand.read.length = 0;
  stand.endsBy = {};
  stillTheAuthority = true;
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
  // Thirty files that moved from *photos* to *Photos*, and both copies of each stand there.
  for (let n = 1; n <= MANY; n += 1) {
    const [old, now] = [`photos/${n}.jpg`, `Photos/${n}.jpg`];
    for (const path of [old, now]) holds.set(path, `v ${path}`);
    await query(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, source_ref_href, content_hash, status, target_ref, target_version,
                         moved_to_collection, moved_to_natural_key_hash, moved_recorded_at)
       VALUES ($1, $2, 'file', 'Photos', $3, $4, $5, $6, 'copied', $7, $8, 'Photos', $9, now()),
              ($1, $2, 'file', 'Photos', $10, $9, $5, $6, 'copied', $11, $12, NULL, NULL, NULL)`,
      [TENANT, MAPPING, old, key(2 * n), `id:${n}`, `h:${n}`, JSON.stringify({ id: old }), `v ${old}`, key(2 * n + 1), now, JSON.stringify({ id: now }), `v ${now}`],
    );
  }
});

describe('the managed pass and an order for all old copies', () => {
  it('reads the files first and then removes them, each with a receipt, and says so in the run', async () => {
    holds.set('photos/7.jpg', 'somebody changed it');
    await press();
    await aPass();
    expect(stand.read, 'all were there when the files were read').toEqual([2 * MANY]);
    expect(oldOnes()).toBe(1);
    expect([...holds.keys()].filter((path) => path.startsWith('Photos/'))).toHaveLength(MANY);
    expect(await order()).toMatchObject({ count: MANY, removed: MANY - 1, stayed: [{ code: 'edited_on_target', count: 1 }], state: 'done' });
    expect(await receipts()).toEqual(Array(MANY - 1).fill({ state: 'applied', action: 'relocation', kind: 'binned' }));
    expect(await lines()).toEqual([`old copies of files that moved: ${MANY - 1} removed by one press, 1 left where they are`]);
    // And an order is carried out once.
    await query('DELETE FROM run_event');
    await aPass();
    expect([oldOnes(), (await receipts()).length, await lines()]).toEqual([1, MANY - 1, []]);
  });

  it('removes nothing that nobody ordered', async () => {
    await aPass();
    expect([oldOnes(), await receipts(), await lines(), await order()]).toEqual([MANY, [], [], undefined]);
  });

  it('removes nothing after a pass that was told to stop, and the next one goes on with the order', async () => {
    await press();
    stand.endsBy = { haltPause: { reason: 'no_longer_runs', noticedAt: '2027-01-02T09:00:00.000Z', ranForMs: 12 } };
    await aPass();
    expect([oldOnes(), await receipts(), (await order())?.state]).toEqual([MANY, [], 'going']);
    stand.endsBy = {};
    await aPass();
    expect([oldOnes(), (await order())?.state]).toEqual([0, 'done']);
  });

  it.each(['and the order goes on', 'and somebody stopped it since'])('what a pass was cut off at gets its receipt in the next one, and none twice: %s', async (then) => {
    await press();
    const cursors = new PgCursorStore(db);
    const ordered = (await order())!;
    // The worker was killed while four went. Three are gone by the books, and one of those has its receipt.
    const four = [1, 2, 3, 4].map((n) => key(2 * n));
    for (const n of [1, 2, 3]) {
      holds.delete(`photos/${n}.jpg`);
      await query(`UPDATE item SET status = 'tombstoned', deletion_applied_at = now(), move_acknowledged_at = now() WHERE natural_key_hash = $1`, [key(2 * n)]);
    }
    await query(
      `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, action, state, finished_at, kind) VALUES ($1, $2, $3, 'relocation', 'applied', now(), 'binned')`,
      [TENANT, MAPPING, four[0]],
    );
    await noteOldCopiesGone({ cursors, ...of }, { of: ordered.orderedAt, removed: 0, stayed: {}, now: four });
    if (then === 'and somebody stopped it since') await stopOldCopies({ cursors, ...of }, new Date());
    for (let n = 0; n < 2; n += 1) await aPass();
    const went = then === 'and the order goes on' ? MANY : 3;
    expect(await order()).toMatchObject({ removed: went, state: then === 'and the order goes on' ? 'done' : 'stopped' });
    const kept = await query<{ natural_key_hash: string; kind: string | null }>('SELECT natural_key_hash, kind FROM apply_receipt WHERE mapping_id = $1', [MAPPING]);
    expect([kept.length, new Set(kept.map(({ natural_key_hash }) => natural_key_hash)).size]).toEqual([went, went]);
    // What became of the two that nobody heard of is not known any more.
    expect(kept.filter(({ kind }) => kind === null).map(({ natural_key_hash }) => natural_key_hash).sort()).toEqual(four.slice(1, 3));
  });

  it('removes nothing once the files have switched over', async () => {
    await press();
    stillTheAuthority = false;
    await aPass();
    expect([oldOnes(), await receipts()]).toEqual([MANY, []]);
    expect(await order()).toMatchObject({ removed: 0, state: 'stopped', stoppedBecause: 'after_cutover' });
  });
});
