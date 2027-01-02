// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ORDER FOR OLD COPIES GOES ON AT ONCE (workplan 0058 T32).
 *
 * *Remove all old copies* can be for thousands of files, and a pass gives the order a quarter of an hour. On the hourly schedule most of a day
 * was waiting. Here are the worker's own pass and the tick's own run, on a real PostgreSQL, each in its own role: the pass leaves its order
 * with files to go, and the tick starts the next one, round after round until there are none. Then the schedule decides again.
 *
 * Stood in for are the accounts, the runner the tick asks, and the hours: a removal takes a minute here, and the run rows are moved back.
 * Handed its database, as every integration test is. UUID family: 0058c320-e29b-41d4-a716-44665544xxxx.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { asMappingId, asTenantId, oldCopiesOf, orderOldCopies, readOldCopiesOrder } from '@openmig/shared';
import { createPgDb, PgCursorStore, PgLedger } from '@openmig/ledger';
import { asAppUser, asSystemRole } from '../../../../packages/testing/src/managed-job.ts';
import type { JobRunnerPort, RunContext } from './run-context.ts';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const P = '0058c320-e29b-41d4-a716-4466554400';
const [TENANT, MAPPING] = [`${P}01`, `${P}05`];
const of = { tenantId: asTenantId(TENANT), mappingId: asMappingId(MAPPING) };
const MANY = 40;
const key = (n: number): string => `58c320${n.toString(16).padStart(58, '0')}`;

/** The new account, by path, each with its version there. And what time it is, for whoever removes something from it. */
const account = vi.hoisted(() => ({ holds: new Map<string, string>(), minutes: 0, deps: undefined as undefined | (() => Record<string, unknown>) }));
vi.mock('@openmig/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/core')>()),
  runFileSync: async () => ({ collectionsListed: 1, scanned: 40, created: 0, updated: 0, adopted: 0, skipped: 40, moves: [], deletions: [] }),
}));
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
  buildDomainDepsFromMapping: async () => ({ ...account.deps!(), close: () => Promise.resolve() }),
}));

let started = 0;
const runner: JobRunnerPort = {
  name: 'pg-boss',
  enqueue: async (_queue, payload) => {
    if (payload.tenantId === TENANT && payload.mappingId === MAPPING) started += 1;
    return { runId: `${P}99` };
  },
  enqueueAndWait: () => Promise.reject(new Error('nothing waits for a pass')),
  verdict: async () => 'finished',
  cancel: async () => undefined,
};
type Job = (payload: unknown, context: RunContext) => Promise<unknown>;

let owner: Pool;
let db: ReturnType<typeof createPgDb>;
let runPass: Job;
let runTick: Job;
const aPass = (n: number) => runPass({ tenantId: TENANT, mappingId: MAPPING }, { runId: `0058c320-pass-${n}`, runner });
const order = () => readOldCopiesOrder({ cursors: new PgCursorStore(db), ...of });
const oldOnes = () => [...account.holds.keys()].filter((path) => path.startsWith('photos/')).length;
async function theTickStartsIt(): Promise<boolean> {
  started = 0;
  await runTick({}, { runner });
  return started > 0;
}
/** That many minutes go by after the last pass began. What the pass wrote down it wrote at its end, a quarter of an hour later. */
const itBegan = (minutes: number) =>
  owner.query(`UPDATE run SET started_at = now() - $2::interval WHERE tenant_id = $1 AND started_at = (SELECT max(started_at) FROM run WHERE tenant_id = $1)`, [TENANT, `${minutes} minutes`]);

const forgetTheRows = async (): Promise<void> => {
  await owner.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
  await owner.query('DELETE FROM sync_tick_beat WHERE task = ANY($1)', [['managed-sync-tick', 'managed-sync-tick-pg-boss', 'managed-sync-tick-trigger']]);
};

beforeAll(async () => {
  owner = new Pool({ connectionString: PG });
  db = createPgDb(PG);
  await forgetTheRows();
  await owner.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'A round with no time left', 'active')`, [TENANT]);
  for (const [connection, role, kind, mailbox] of [[`${P}11`, 'source', 'dropbox', `${P}03`], [`${P}12`, 'target', 'nextcloud', `${P}04`]]) {
    await owner.query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1, $2, $3, $4, $4, '{}', 'connected')`, [connection, TENANT, role, kind]);
    await owner.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [mailbox, TENANT, connection]);
  }
  // Once a day, and its first copy is done. So the tick starts nothing of it for hours.
  await owner.query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, name, status, schedule) VALUES ($1, $2, $3, $4, 'files', 'active', $5)`,
    [MAPPING, TENANT, `${P}03`, `${P}04`, `0 ${(new Date().getUTCHours() + 12) % 24} * * *`],
  );
  await owner.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'file', true)`, [TENANT, MAPPING]);
  await owner.query(`INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at, first_completed_at) VALUES ($1, $2, 'file', 'completed', now(), now())`, [TENANT, MAPPING]);
  for (let n = 1; n <= MANY; n += 1) {
    const [old, now] = [`photos/${n}.jpg`, `album/${n}.jpg`];
    for (const path of [old, now]) account.holds.set(path, `v ${path}`);
    await owner.query(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, source_ref_href, content_hash, status, target_ref, target_version,
                         moved_to_collection, moved_to_natural_key_hash, moved_recorded_at)
       VALUES ($1, $2, 'file', 'album', $3, $4, $5, $6, 'copied', $7, $8, 'album', $9, now()),
              ($1, $2, 'file', 'album', $10, $9, $5, $6, 'copied', $11, $12, NULL, NULL, NULL)`,
      [TENANT, MAPPING, old, key(2 * n), `id:${n}`, `h:${n}`, JSON.stringify({ id: old }), `v ${old}`, key(2 * n + 1), now, JSON.stringify({ id: now }), `v ${now}`],
    );
  }
  account.deps = () => ({
    ledger: new PgLedger(db),
    cursors: new PgCursorStore(db),
    stillTheAuthority: async () => true,
    target: {
      hasItem: async (id: string) => account.holds.has(id),
      keepsNamesApart: async () => true,
      standsAs: async (id: string, recorded?: string) => (!account.holds.has(id) ? 'gone' : account.holds.get(id) === recorded ? 'written' : 'changed'),
      removeItem: async (id: string) => {
        account.minutes += 1;
        return account.holds.delete(id) ? { kind: 'binned' } : { kind: 'deleted' };
      },
    },
  });

  vi.stubEnv('APP_DATABASE_URL', asAppUser(PG));
  vi.stubEnv('SYSTEM_DATABASE_URL', asSystemRole(PG));
  vi.stubEnv('MAX_PASSES_IN_FLIGHT', '100000');
  vi.stubEnv('MAX_PASSES_PER_ORGANISATION', '100000');
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  ({ runDeltaSyncRun: runPass } = (await import('./run-delta-sync.ts')) as unknown as { runDeltaSyncRun: Job });
  ({ managedSyncTickRun: runTick } = (await import('./managed-sync-tick.ts')) as unknown as { managedSyncTickRun: Job });
}, 120_000);

afterAll(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await forgetTheRows();
  await owner.end();
});

describe('the tick, after a pass that had no time left for an order', () => {
  it('starts the next one, round after round, until each old copy was asked about', async () => {
    await aPass(0);
    await itBegan(16);
    expect(await theTickStartsIt(), 'nobody ordered anything, and the schedule is hours away').toBe(false);

    const open = oldCopiesOf(await new PgLedger(db).listMoves(of.tenantId, of.mappingId, 'file'));
    expect(open).toHaveLength(MANY);
    await orderOldCopies({ cursors: new PgCursorStore(db), ...of }, open, new Date());

    const real = Date.now.bind(Date);
    let rounds = 0;
    for (; (await order())?.state === 'going' && rounds < 9; rounds += 1) {
      // Each removal takes a minute, and no clock but this process's knows it.
      account.minutes = 0;
      const clock = vi.spyOn(Date, 'now').mockImplementation(() => real() + account.minutes * 60_000);
      await aPass(rounds + 1);
      clock.mockRestore();
      await itBegan(16);
      const goesOn = (await order())?.state === 'going';
      expect(await theTickStartsIt(), `after round ${rounds + 1}, with ${oldOnes()} to go`).toBe(goesOn);
      // And not twice for one round: a pass that began since has to say so itself.
      await itBegan(0);
      expect(await theTickStartsIt(), 'right after one began').toBe(false);
      await itBegan(16);
    }
    expect(rounds, 'it took more than one').toBeGreaterThan(1);
    expect([oldOnes(), await order()]).toMatchObject([0, { count: MANY, removed: MANY, state: 'done' }]);
  }, 60_000);
});
