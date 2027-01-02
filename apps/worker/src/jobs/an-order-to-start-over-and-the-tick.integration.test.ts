// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE SYNC TICK AND AN ORDER TO START OVER (workplan 0190 T5), on a real PostgreSQL, as the role that the tick connects as.
 *
 * An order pauses its migration, and the tick starts runs for running migrations alone. So it asks for the orders apart, in one statement
 * for all of them (`orders-to-start-over.ts`), and the run asks the function in shared. Held here:
 *  - the statement answers as that function does, for every state an order can be in, and for what cannot be read;
 *  - the tick starts a run for what is to be counted or removed, though the migration is paused, and none for what waits for its owner,
 *    though its status says that it runs;
 *  - within its own limits: the organisation open and not held, one run at a time, the places there are, and seldomer where it keeps failing;
 *  - the run for an order is no pass: it puts off no later pass;
 *  - the statement reads no folder's cursor.
 *
 * UUID family: 0190a501-e29b-41d4-a716-44665544xxxx.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { PgCursorStore, createPgDb } from '@openmig/ledger';
import {
  START_OVER_COUNTED_KEY, START_OVER_ORDERED_KEY, START_OVER_REMOVED_KEY, asMappingId, asTenantId, confirmStartOver, noteStartOverCounted, noteStartOverRemoved,
  orderStartOver, startOverAsksOfAPass, startOverOrdered, stopStartOver, type StartOverOf,
} from '@openmig/shared';
import { asAppUser, asSystemRole } from '../../../../packages/testing/src/managed-job.ts';
import { ORDERS_TO_START_OVER_SQL, ordersToStartOver, startsARun, type OrderRow } from './orders-to-start-over.ts';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const P = '0190a501-e29b-41d4-a716-4466554400';
const [TENANT, HELD, CLOSED] = [`${P}01`, `${P}02`, `${P}03`];
const TENANTS = [TENANT, HELD, CLOSED];
const MAPPING = `${P}31`;
const NOW = new Date('2027-01-02T10:00:00.000Z');
const COUNTED = '2027-01-02T10:05:00.000Z';
const ENDED = '2027-01-02T11:00:00.000Z';
const STALE = 2 * 3600 * 1000;

let owner: Pool;
let system: Pool;
let books: PgCursorStore;
let db: ReturnType<typeof createPgDb>;
let tick: (payload: unknown, context: unknown) => Promise<Record<string, unknown>>;
let started: { mappingId: string; domains?: string[] }[] = [];

const of = (mappingId: string = MAPPING, tenantId: string = TENANT): StartOverOf => ({ cursors: books, tenantId: asTenantId(tenantId), mappingId: asMappingId(mappingId) });
const ours = (rows: readonly OrderRow[]) => rows.filter(({ tenant_id }) => TENANTS.includes(tenant_id));
const asked = async () => ours(await ordersToStartOver(system, STALE));
const setRaw = (key: string, value: string) => books.set(asTenantId(TENANT), asMappingId(MAPPING), key, { value });
const status = (word: string) => owner.query('UPDATE mailbox_mapping SET status = $2 WHERE id = $1', [MAPPING, word]);
const aTick = async () => {
  started = [];
  const summary = await tick({}, {
    runner: {
      name: 'pg-boss',
      enqueue: async (_queue: string, payload: { tenantId: string; mappingId: string; domains?: string[] }) => {
        if (TENANTS.includes(payload.tenantId)) started.push({ mappingId: payload.mappingId, ...(payload.domains ? { domains: payload.domains } : {}) });
        return { runId: `${P}99` };
      },
      enqueueAndWait: () => Promise.reject(new Error('the tick waits for no pass')),
      verdict: async () => 'live',
      cancel: async () => undefined,
    },
  });
  return { started, summary };
};
const aRun = (minutesAgo: number, state: string, stats: object, mapping = MAPPING) =>
  owner.query(
    `INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, started_at, finished_at, stats)
     VALUES ($1, $2, 'incremental', 'schedule', $3, now() - ($4::int * interval '1 minute'), CASE WHEN $3 = 'running' THEN NULL ELSE now() END, $5)`,
    [TENANT, mapping, state, minutesAgo, JSON.stringify(stats)],
  );

async function forget(): Promise<void> {
  for (const table of ['organisation_hold', 'run', 'cursor', 'path_lifecycle', 'scope_selection', 'migration_status', 'mailbox_mapping', 'mailbox', 'connection']) {
    await owner.query(`DELETE FROM ${table} WHERE tenant_id = ANY($1::uuid[])`, [TENANTS]);
  }
  await owner.query('DELETE FROM tenant WHERE id = ANY($1::uuid[])', [TENANTS]);
  // Another file's beat would make this file's ticks wait for a runner that is not there.
  await owner.query(`DELETE FROM sync_tick_beat WHERE task LIKE 'managed-sync-tick%'`);
}
async function aMigration(tenant: string, mapping: string, state = 'paused'): Promise<void> {
  await owner.query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, name, status) VALUES ($1, $2, (SELECT id FROM mailbox WHERE tenant_id = $2), 'over again', $3)`, [mapping, tenant, state]);
  await owner.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [tenant, mapping]);
}

beforeAll(async () => {
  owner = new Pool({ connectionString: PG, max: 2 });
  system = new Pool({ connectionString: asSystemRole(PG), max: 2 });
  db = createPgDb(PG);
  books = new PgCursorStore(db);
  vi.stubEnv('SYSTEM_DATABASE_URL', asSystemRole(PG));
  vi.stubEnv('APP_DATABASE_URL', asAppUser(PG));
  tick = (await import('./managed-sync-tick.ts')).managedSyncTickRun as unknown as typeof tick;
}, 120_000);

beforeEach(async () => {
  // Free's pace, a pass a day, is not what this is about.
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  // Another file's due migrations may not take this one's place under the caps.
  vi.stubEnv('MAX_PASSES_IN_FLIGHT', '100000');
  vi.stubEnv('MAX_PASSES_PER_ORGANISATION', '100000');
  await forget();
  for (const [n, tenant] of TENANTS.entries()) {
    await owner.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'over again', $2)`, [tenant, tenant === CLOSED ? 'suspended' : 'active']);
    await owner.query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, status) VALUES ($1, $2, 'source', 'imap', 'mail', 'connected')`, [`${P}1${n}`, tenant]);
    await owner.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [`${P}2${n}`, tenant, `${P}1${n}`]);
  }
  await aMigration(TENANT, MAPPING);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  if (owner) {
    await forget();
    await owner.end();
  }
  await system?.end();
  await db?.$pool.end();
});

const places = [{ domain: 'file' as const, id: 'Photos', name: 'Photos' }];
/** An order in each state there is, as the doors and the passes leave it. */
const STATES: Record<string, () => Promise<void>> = {
  'nobody ordered anything': async () => undefined,
  'an order that was withdrawn': () => setRaw(START_OVER_ORDERED_KEY, ''),
  'to be counted': async () => void (await orderStartOver(of(), { kinds: ['email'] }, NOW)),
  'counted in part': async () => {
    const { orderedAt } = await orderStartOver(of(), { kinds: ['email'] }, NOW);
    await noteStartOverCounted(of(), { of: orderedAt, kinds: { email: { goes: 3, alreadyGone: 0, stays: {}, after: 'ab' } } });
  },
  'counted, and waiting': counted,
  'a count that ended it': async () => {
    const { orderedAt } = await orderStartOver(of(), { kinds: ['email'] }, NOW);
    await noteStartOverCounted(of(), { of: orderedAt, kinds: {}, endedAt: COUNTED, because: 'old_account_has_less' });
  },
  'a count of an earlier order': async () => {
    await counted();
    await stopStartOver(of(), NOW);
    await orderStartOver(of(), { kinds: ['email'] }, NOW);
  },
  'stopped while it waited': async () => {
    await counted();
    await stopStartOver(of(), NOW);
  },
  'confirmed': confirmed,
  'confirmed, and removed in part': () => removed({}),
  'confirmed after an earlier removal': async () => {
    await confirmed();
    await noteStartOverRemoved(of(), { of: '2026-12-01T00:00:00.000Z', kinds: {}, endedAt: ENDED });
  },
  'confirmed, with its count lost': async () => {
    await confirmed();
    await setRaw(START_OVER_COUNTED_KEY, '{');
  },
  'stopped during the removal': async () => {
    await removed({});
    await stopStartOver(of(), NOW);
  },
  'ended, and asking about places': () => removed({ endedAt: ENDED, places: { removed: 1, asked: places } }),
  'ended, with an answer about the places': async () => {
    await removed({ endedAt: ENDED, places: { removed: 1, asked: places } });
    await answered();
  },
  'ended, and a pass went through the answer': async () => {
    await removed({ endedAt: ENDED, places: { removed: 2, answeredAt: ENDED } });
    await answered();
  },
  'ended, and the answer is to leave them all': async () => {
    await removed({ endedAt: ENDED, places: { removed: 1, asked: places } });
    await answered([]);
  },
  'ended, and stopped after an answer': async () => {
    await removed({ endedAt: ENDED, places: { removed: 1, asked: places } });
    await answered();
    await stopStartOver(of(), NOW);
  },
  ...Object.fromEntries(
    ['{', 'null', '7', '[]', '"text"', '{}', '{"at":7,"kinds":[]}', '{"at":"x"}', '{"at":"x","kinds":{}}', '{"at":"x","kinds":null}', '{"at":"x\\u0000","kinds":["email"]}'].map(
      (broken) => [`an order that says ${broken}`, () => setRaw(START_OVER_ORDERED_KEY, broken)],
    ),
  ),
  'a count that is no count': async () => {
    await orderStartOver(of(), { kinds: ['email'] }, NOW);
    await setRaw(START_OVER_COUNTED_KEY, JSON.stringify({ of: 7, kinds: null, endedAt: COUNTED }));
  },
};
async function counted(): Promise<void> {
  const { orderedAt } = await orderStartOver(of(), { kinds: ['email'] }, NOW);
  await noteStartOverCounted(of(), { of: orderedAt, kinds: { email: { goes: 3, alreadyGone: 0, stays: {}, done: true } }, endedAt: COUNTED });
}
async function confirmed(): Promise<void> {
  await counted();
  expect((await confirmStartOver(of(), { countedAt: COUNTED, goes: 3 }, NOW))?.state).toBe('removing');
}
async function removed(how: object): Promise<void> {
  await confirmed();
  await noteStartOverRemoved(of(), { of: (await startOverOrdered(of()))!.confirmed!.at, kinds: { email: { goes: 1, alreadyGone: 0, stays: {} } }, ...how });
}
async function answered(which: readonly object[] = places): Promise<void> {
  await setRaw(START_OVER_ORDERED_KEY, JSON.stringify({ ...(await startOverOrdered(of()))!, places: { at: ENDED, which } }));
}

describe('what the tick reads of an order', () => {
  it.each(Object.entries(STATES))('%s: as the run reads it', async (what, make) => {
    await make();
    const [row] = await asked();
    // Postgres keeps no zero character in its json, so it cannot read an order that has one, and reads none. Nobody writes one.
    const reads = what.includes('u0000') ? undefined : await startOverAsksOfAPass(of());
    expect(row?.step).toBe(reads);
  });

  it('asks of each state something, or nothing, as the plan says', async () => {
    const words: Record<string, string | undefined> = {};
    for (const [what, make] of Object.entries(STATES)) {
      await owner.query('DELETE FROM cursor WHERE mapping_id = $1', [MAPPING]);
      await make();
      const step = (await asked())[0]?.step;
      if (step !== undefined) words[what] = step;
    }
    expect(words).toEqual({
      'to be counted': 'count', 'counted in part': 'count', 'counted, and waiting': 'waits', 'a count of an earlier order': 'count', 'a count that is no count': 'count',
      'confirmed': 'removal', 'confirmed, and removed in part': 'removal', 'confirmed after an earlier removal': 'removal', 'confirmed, with its count lost': 'removal',
      'ended, with an answer about the places': 'places',
    });
  });

  it('one that waits is over once a data type has switched over, and a run has to end it', async () => {
    await counted();
    expect((await asked())[0]?.step).toBe('waits');
    await owner.query(`INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state) VALUES ($1, $2, 'email', 'cutover')`, [TENANT, MAPPING]);
    expect((await asked())[0]?.step).toBe('over');
    await owner.query('DELETE FROM path_lifecycle WHERE mapping_id = $1', [MAPPING]);
    await status('cutover');
    expect((await asked())[0]?.step).toBe('over');
  });

  it('reads no folder’s cursor, among a hundred thousand of them', async () => {
    const one = await owner.connect();
    try {
      await one.query('BEGIN');
      await one.query(
        `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, name, status)
         SELECT gen_random_uuid(), b.tenant_id, b.id, 'many', 'active' FROM mailbox b, generate_series(1, 1000) WHERE b.tenant_id = $1`,
        [TENANT],
      );
      await one.query(
        `INSERT INTO cursor (id, tenant_id, mapping_id, folder_path, cursor_value)
         SELECT gen_random_uuid(), m.tenant_id, m.id, 'Folder ' || n, repeat('x', 200) FROM mailbox_mapping m, generate_series(1, 100) n WHERE m.name = 'many'`);
      await one.query(
        `INSERT INTO cursor (id, tenant_id, mapping_id, folder_path, cursor_value)
         SELECT gen_random_uuid(), tenant_id, id, $1, '{"at":"x","kinds":[]}' FROM mailbox_mapping WHERE name = 'many' LIMIT 20`, [START_OVER_ORDERED_KEY]);
      // As the planner weighs it with a few times more of them: a page read by itself is dear beside one in a row.
      await one.query('SET LOCAL random_page_cost = 20');
      await one.query('ANALYZE cursor');
      await one.query('ANALYZE mailbox_mapping');
      const { rows } = await one.query<{ 'QUERY PLAN': string }>(`EXPLAIN ${ORDERS_TO_START_OVER_SQL}`, [
        START_OVER_ORDERED_KEY, START_OVER_COUNTED_KEY, START_OVER_REMOVED_KEY, STALE, ['incremental'], 60,
      ]);
      const plan = rows.map((r) => r['QUERY PLAN']).join('\n');
      expect(plan).not.toMatch(/(Seq|Bitmap Heap) Scan on cursor/);
      expect(plan.match(/Index (Only )?Scan using cursor_tenant_id_mapping_id_folder_path_key/g)?.length, plan).toBe(3);
    } finally {
      await one.query('ROLLBACK');
      one.release();
    }
  });
});

describe('the tick', () => {
  it('starts nothing for a migration that is paused, and a run once it has an order to count', async () => {
    expect((await aTick()).started).toEqual([]);
    await orderStartOver(of(), { kinds: ['email'] }, NOW);
    const first = await aTick();
    // No data types are named: the order says of which kinds it is.
    expect(first.started).toEqual([{ mappingId: MAPPING }]);
    expect(first.summary.startingOver).toBeGreaterThanOrEqual(1);
  });

  it('starts none while the order waits for its owner, also where the status says that the migration runs, and one once it is confirmed', async () => {
    await status('active');
    expect((await aTick()).started).toEqual([{ mappingId: MAPPING, domains: ['email'] }]);
    await counted();
    expect((await aTick()).started).toEqual([]);
    await confirmStartOver(of(), { countedAt: COUNTED, goes: 3 }, NOW);
    expect((await aTick()).started, 'one run, for the order').toEqual([{ mappingId: MAPPING }]);
    await stopStartOver(of(), NOW);
    expect((await aTick()).started, 'and a pass again once it ended').toEqual([{ mappingId: MAPPING, domains: ['email'] }]);
  });

  it('starts none beside one that runs, and the next one at the next tick after a run whose time was up', async () => {
    await confirmed();
    await aRun(1, 'running', { startingOver: 'removal' });
    expect((await aTick()).started).toEqual([]);
    await owner.query(`UPDATE run SET status = 'succeeded' WHERE tenant_id = $1`, [TENANT]);
    expect((await aTick()).started).toEqual([{ mappingId: MAPPING }]);
  });

  it('starts none for an organisation that is closed or held, and one again after the hold', async () => {
    for (const [tenant, mapping] of [[HELD, `${P}32`], [CLOSED, `${P}33`]] as const) {
      await aMigration(tenant, mapping);
      await orderStartOver(of(mapping, tenant), { kinds: ['email'] }, NOW);
    }
    await owner.query(`INSERT INTO organisation_hold (tenant_id, started_by) VALUES ($1, 'operator')`, [HELD]);
    expect((await aTick()).started).toEqual([]);
    await owner.query('DELETE FROM organisation_hold WHERE tenant_id = $1', [HELD]);
    expect((await aTick()).started).toEqual([{ mappingId: `${P}32` }]);
  });

  it('starts one though the grant was taken back, for it is the run that ends the order', async () => {
    await confirmed();
    await owner.query('UPDATE mailbox_mapping SET grant_withdrawn_at = now() WHERE id = $1', [MAPPING]);
    expect((await aTick()).started).toEqual([{ mappingId: MAPPING }]);
  });

  it('gives it a place among the passes at once, and no more than there are', async () => {
    await confirmed();
    vi.stubEnv('MAX_PASSES_PER_ORGANISATION', '1');
    await aMigration(TENANT, `${P}34`, 'active');
    await aRun(1, 'running', {}, `${P}34`);
    const full = await aTick();
    expect(full.started).toEqual([]);
    expect(full.summary.waiting).toContain(MAPPING);
    await owner.query(`UPDATE run SET status = 'succeeded' WHERE tenant_id = $1`, [TENANT]);
    expect((await aTick()).started).toEqual([{ mappingId: MAPPING }]);
  });

  it('is not stopped by an entry that nobody can read, and has the migration’s passes go on', async () => {
    await status('active');
    for (const broken of ['{', '{"at":7}', '[1]']) {
      await setRaw(START_OVER_ORDERED_KEY, broken);
      expect((await aTick()).started, broken).toEqual([{ mappingId: MAPPING, domains: ['email'] }]);
    }
  });

  it('asks again less often where the runs for it keep failing, and counts them for no pass', async () => {
    await confirmed();
    for (const ago of [30, 20]) await aRun(ago, 'failed', { startingOver: 'removal' });
    expect((await aTick()).started, 'two that failed are no reason to wait').toEqual([{ mappingId: MAPPING }]);
    await aRun(5, 'failed', { startingOver: 'removal' });
    expect((await aTick()).started).toEqual([]);
    await owner.query(`UPDATE run SET started_at = started_at - interval '2 hours' WHERE tenant_id = $1`, [TENANT]);
    expect((await aTick()).started).toEqual([{ mappingId: MAPPING }]);
    // Started again after it: none of those was a pass, so the first pass is due as if they had not run, and is not held back.
    await aRun(70, 'succeeded', {});
    for (let n = 0; n < 3; n += 1) await aRun(5, 'failed', { startingOver: 'removal' });
    await owner.query(`UPDATE run SET started_at = now() - interval '1 minute' WHERE tenant_id = $1 AND status = 'failed'`, [TENANT]);
    await stopStartOver(of(), NOW);
    await status('active');
    expect((await aTick()).started).toEqual([{ mappingId: MAPPING, domains: ['email'] }]);
  });

  it('waits a quarter of an hour after a run in which an account gave no answer', async () => {
    await confirmed();
    await aRun(10, 'succeeded', { startingOver: 'removal', noAnswer: true });
    expect((await aTick()).started).toEqual([]);
    await owner.query(`UPDATE run SET started_at = started_at - interval '6 minutes' WHERE tenant_id = $1`, [TENANT]);
    expect((await aTick()).started).toEqual([{ mappingId: MAPPING }]);
    await aRun(1, 'succeeded', { startingOver: 'removal' });
    expect((await aTick()).started, 'one that was answered, or whose time was up, is followed at once').toEqual([{ mappingId: MAPPING }]);
  });

  it('starts nothing at all where it cannot read the orders, and the next tick asks again', async () => {
    await orderStartOver(of(), { kinds: ['email'] }, NOW);
    await owner.query('REVOKE SELECT (cursor_value) ON cursor FROM ownpace_system');
    try {
      await expect(aTick()).rejects.toThrow(/managed-sync-tick failed/);
      expect(started).toEqual([]);
    } finally {
      await owner.query('GRANT SELECT (cursor_value) ON cursor TO ownpace_system');
    }
    expect((await aTick()).started).toEqual([{ mappingId: MAPPING }]);
  });
});

describe('whether a run starts for it now', () => {
  const row = (over: Partial<OrderRow>): OrderRow => ({ id: MAPPING, tenant_id: TENANT, step: 'count', running: false, last_started: null, no_answer: false, consecutive_failures: '0', ...over });
  it.each([
    ['to count', row({}), true],
    ['to remove', row({ step: 'removal' }), true],
    ['to remove the places', row({ step: 'places' }), true],
    ['to end it after a switch', row({ step: 'over' }), true],
    ['to end it, a minute after a run that did not', row({ step: 'over', last_started: new Date(NOW.getTime() - 60_000) }), false],
    ['while it waits for its owner', row({ step: 'waits' }), false],
    ['while one runs', row({ running: true }), false],
    ['after a dozen that failed, an hour later', row({ consecutive_failures: '12', last_started: new Date(NOW.getTime() - 3_600_000) }), false],
  ])('%s', (_what, order, starts) => expect(startsARun(order, NOW)).toBe(starts));
});
