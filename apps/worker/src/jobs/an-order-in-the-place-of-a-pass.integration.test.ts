// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE MANAGED PASS AND AN ORDER TO START OVER (workplan 0190 T5, §4): the worker's own run, on a real PostgreSQL, on the pools it opens itself.
 *
 * What is counted and removed is core's, and stood in for here, as the two mailboxes are. Held here is what this edition does around it:
 *  - a run that finds an order copies nothing, whatever the migration's status says, and its row, its log and the audit log say what it was;
 *  - what core is handed: each kind opened as its pass opens it, whether anything has switched over, and why the run stops;
 *  - an order that comes while a pass copies stops that pass;
 *  - what was copied once is not counted again, also not at the data ceiling, where just that much may be copied.
 *
 * UUID family: 0190a502-e29b-41d4-a716-44665544xxxx.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import type { StartOverDeps, StartOverInThisPass } from '@openmig/core';
import { PgCursorStore, createPgDb, withTenant, type LedgerDriver } from '@openmig/ledger';
import { deriveComputeForPeriod } from '@openmig/managed';
import {
  START_OVER_REMOVED_KEY, asMappingId, asTenantId, bytesToCopyAgain, confirmStartOver, noteStartOverCounted, noteStartOverRemoved, orderStartOver, startOverOrdered,
  stopStartOver, type DiscoveryDomain, type MappingId, type RawMessage, type TenantId,
} from '@openmig/shared';
import { MemorySource, MemoryTarget } from '../../../../packages/core/src/__testing__/memory.ts';
import { asAppUser, asSystemRole, NOTHING_ASKED } from '../../../../packages/testing/src/managed-job.ts';

type Carry = (deps: StartOverDeps, until: number) => Promise<StartOverInThisPass | 'waits_for_its_owner' | undefined>;
const stand = vi.hoisted(() => ({
  accounts: undefined as undefined | { source: unknown; target: unknown },
  carry: undefined as undefined | ((deps: never, until: number) => Promise<unknown>),
  opened: [] as string[],
  closed: [] as string[],
  read: [] as unknown[],
}));

vi.mock('@openmig/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/core')>()),
  carryOutStartOver: (deps: never, until: number) => stand.carry!(deps, until),
  readTheOldAccount: async (domain: string, deps: unknown, stops: unknown) => {
    stand.read.push([domain, deps, stops]);
    return { has: () => 'there', collections: [] };
  },
}));
// The builders, which would sign in to two accounts. The ledger and the cursors are the real ones, scoped as they scope them.
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => {
  const { PgCursorStore: Cursors, PgLedger, tenantScopedDb } = await import('@openmig/ledger');
  const built = (kind: string) => (pool: LedgerDriver, tenantId: TenantId, mappingId: MappingId) => {
    stand.opened.push(kind);
    const db = tenantScopedDb(pool, tenantId);
    return Promise.resolve({
      ...stand.accounts!, tenantId, mappingId, ledger: new PgLedger(db), cursors: new Cursors(db), sourceIsAuthorityOnExistence: true,
      stillTheAuthority: () => Promise.resolve(true), targetFolderPrefix: 'From before', close: async () => void stand.closed.push(kind),
    });
  };
  return {
    ...(await importOriginal<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
    buildDepsFromMapping: built('the pass of mail'),
    buildDomainDepsFromMapping: (pool: LedgerDriver, tenantId: TenantId, mappingId: MappingId, domain: string) => built(domain)(pool, tenantId, mappingId),
  };
});

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const P = '0190a502-e29b-41d4-a716-4466554400';
const [TENANT, MAPPING] = [`${P}01`, `${P}31`];
const NOW = new Date('2027-01-02T10:00:00.000Z');
const COUNTED = '2027-01-02T10:05:00.000Z';
const A_LETTER = 1000;

let owner: Pool;
let worker: Pool;
let db: ReturnType<typeof createPgDb>;
let old: MemorySource;
let fresh: MemoryTarget;
let runPass: (payload: unknown, context: unknown) => Promise<Record<string, unknown>>;
let runs = 0;

const of = () => ({ cursors: new PgCursorStore(db), tenantId: asTenantId(TENANT), mappingId: asMappingId(MAPPING) });
const aPass = (runId = `0190a502-pass-${(runs += 1)}`) => runPass({ tenantId: TENANT, mappingId: MAPPING }, { ...NOTHING_ASKED, runId, attempt: 1 });
const rows = async <R>(sql: string): Promise<R[]> => (await owner.query(sql.replaceAll('$T', `'${TENANT}'`).replaceAll('$M', `'${MAPPING}'`))).rows as R[];
const runRows = () => rows<{ status: string; stats: Record<string, unknown>; finished: boolean }>('SELECT status, stats, finished_at IS NOT NULL AS finished FROM run WHERE mapping_id = $M ORDER BY started_at, created_at');
const lines = async () => (await rows<{ level: string; message: string }>('SELECT e.level, e.message FROM run_event e JOIN run r ON r.id = e.run_id WHERE r.mapping_id = $M ORDER BY e.at')).map((e) => `${e.level}: ${e.message}`);
const audited = () => rows<{ actor: string; action: string; detail: Record<string, unknown> }>('SELECT actor, action, detail FROM audit_log WHERE tenant_id = $T ORDER BY at');
const metered = async () => Number((await rows<{ bytes: string }>('SELECT bytes FROM bytes_moved WHERE tenant_id = $T'))[0]?.bytes ?? 0);
const letters = (from: number, to: number) => {
  for (let n = from; n <= to; n += 1) {
    const head = `Message-ID: <letter-${n}@example.org>\r\nSubject: ${n}\r\n\r\n`;
    old.add({ folderPath: 'INBOX', messageId: `<letter-${n}@example.org>`, rfc822: head + 'x'.repeat(A_LETTER - head.length) });
  }
};

const order = (kinds: readonly DiscoveryDomain[] = ['email']) => orderStartOver(of(), { kinds }, NOW);
async function counted(): Promise<void> {
  const { orderedAt } = await order();
  await noteStartOverCounted(of(), { of: orderedAt, kinds: { email: { goes: 3, alreadyGone: 0, stays: { theirs: { count: 2, names: ['Invoice of May'] } }, done: true } }, endedAt: COUNTED });
}
async function confirmed(): Promise<string> {
  await counted();
  await confirmStartOver(of(), { countedAt: COUNTED, goes: 3 }, NOW);
  return (await startOverOrdered(of()))!.confirmed!.at;
}
/** A removal that came to its end: so many bytes of mail went, and the books are as they were before anything was copied. */
async function startedOver(bytes: number): Promise<void> {
  await noteStartOverRemoved(of(), { of: await confirmed(), kinds: { email: { goes: 3, alreadyGone: 0, stays: {}, bytes, done: true } }, endedAt: COUNTED });
  for (const table of ['item', 'migration_status']) await owner.query(`DELETE FROM ${table} WHERE mapping_id = $1`, [MAPPING]);
  await owner.query(`DELETE FROM cursor WHERE mapping_id = $1 AND NOT starts_with(folder_path, E'\\x01')`, [MAPPING]);
  fresh = new MemoryTarget();
  stand.accounts = { source: old, target: fresh };
}

const forget = async () => {
  await owner.query('DELETE FROM organisation_hold WHERE tenant_id = $1', [TENANT]);
  await owner.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
};

beforeAll(async () => {
  owner = new Pool({ connectionString: PG, max: 2 });
  worker = new Pool({ connectionString: asAppUser(PG), max: 2 });
  db = createPgDb(PG);
  vi.stubEnv('APP_DATABASE_URL', asAppUser(PG));
  vi.stubEnv('SYSTEM_DATABASE_URL', asSystemRole(PG));
  ({ runDeltaSyncRun: runPass } = (await import('./run-delta-sync.ts')) as unknown as { runDeltaSyncRun: typeof runPass });
}, 120_000);

beforeEach(async () => {
  // Past the alpha, where the data ceiling holds.
  vi.stubEnv('OWNPACE_STAGE', 'beta');
  await forget();
  await owner.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'over again', 'active')`, [TENANT]);
  for (const [n, role] of ['source', 'target'].entries()) {
    await owner.query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1, $2, $3, 'imap', $3, '{}', 'connected')`, [`${P}1${n}`, TENANT, role]);
    await owner.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [`${P}2${n}`, TENANT, `${P}1${n}`]);
  }
  await owner.query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, name, status) VALUES ($1, $2, $3, $4, 'over again', 'active')`, [MAPPING, TENANT, `${P}20`, `${P}21`]);
  await owner.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [TENANT, MAPPING]);
  old = new MemorySource();
  fresh = new MemoryTarget();
  stand.accounts = { source: old, target: fresh };
  stand.carry = () => Promise.reject(new Error('nothing was ordered, so nothing is carried out'));
  for (const seen of [stand.opened, stand.closed, stand.read]) seen.length = 0;
  letters(1, 3);
});

afterEach(() => void vi.restoreAllMocks());

afterAll(async () => {
  vi.unstubAllEnvs();
  if (owner) {
    await forget();
    await owner.end();
  }
  await worker?.end();
  await db?.$pool.end();
});

/** Mail has switched over on its own, and calendars have not. Then the migration, which the order paused, says *paused*. */
async function mailSwitchedOver(): Promise<void> {
  await owner.query(`UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [MAPPING]);
  await owner.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'calendar', true)`, [TENANT, MAPPING]);
  await owner.query(`INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state) VALUES ($1, $2, 'email', 'cutover'), ($1, $2, 'calendar', 'paused')`, [TENANT, MAPPING]);
}
const carries = (what: Carry) => void (stand.carry = what as never);

describe('a run that finds an order', () => {
  it('copies while there is none, so the cases below mean something', async () => {
    await aPass();
    expect(fresh.size()).toBe(3);
    expect(Object.keys((await runRows())[0]!.stats.domainSeconds as object)).toEqual(['email']);
    expect(await metered()).toBe(3 * A_LETTER);
  });

  it('carries it out and copies nothing, though the status says that the migration runs', async () => {
    await order();
    const untils: number[] = [];
    carries(async (_deps, until) => {
      untils.push(until - Date.now());
      const { at } = (await startOverOrdered(of()))!;
      await noteStartOverCounted(of(), { of: at, kinds: { email: { goes: 3, alreadyGone: 1, stays: { theirs: { count: 2, names: ['Invoice of May'] } }, done: true } }, endedAt: COUNTED });
      return { step: 'count', went: 3, stayed: 2, ended: 'done' };
    });
    expect(await aPass()).toMatchObject({ success: true, asked: ['email'], domains: {}, stoppedBefore: 'email', stoppedBecause: 'starting_over' });
    expect([fresh.size(), stand.opened]).toEqual([0, []]);
    // Within the hour that the queue gives a run.
    expect(untils[0]).toBeGreaterThan(50 * 60_000);
    expect(untils[0]).toBeLessThanOrEqual(55 * 60_000);
    // Its row is no pass's: no data type has seconds, and none was marked.
    expect(await runRows()).toEqual([{ status: 'succeeded', finished: true, stats: { startingOver: 'count', itemsProcessed: 0, errors: 0 } }]);
    expect(await rows('SELECT domain FROM migration_status WHERE mapping_id = $M')).toEqual([]);
    expect(await lines()).toEqual(['info: starting over: 3 copies counted that go, and 2 that stay. Each was asked about']);
    expect(await audited()).toEqual([{
      actor: 'system:starting-over', action: 'start_over.counted',
      detail: { mappingId: MAPPING, step: 'count', count: 3, kinds: [{ domain: 'email', goes: 3, stays: 2, alreadyGone: 1 }], ended: 'done' },
    }]);
    expect(JSON.stringify([await lines(), await audited()])).not.toContain('Invoice');
  });

  it('copies nothing and concludes nothing while the order waits for its owner', async () => {
    await counted();
    carries(async () => 'waits_for_its_owner');
    await aPass();
    expect([fresh.size(), (await runRows())[0]!.stats.startingOver, await audited()]).toEqual([0, 'waits', []]);
    expect(await lines()).toEqual(['info: starting over: it is counted, and waits for its owner to confirm it. Nothing was copied, and nothing was removed']);
  });

  it('copies nothing either where the order was over by the time core got to it', async () => {
    await confirmed();
    carries(async () => {
      await stopStartOver(of(), NOW);
      return undefined;
    });
    await aPass();
    expect([fresh.size(), (await runRows())[0]!.status]).toEqual([0, 'succeeded']);
  });

  it('is a pass again once the order ended', async () => {
    await counted();
    await stopStartOver(of(), NOW);
    await aPass();
    expect(fresh.size()).toBe(3);
  });

  it('says on its row where an account gave no answer, for the tick to wait a while', async () => {
    await confirmed();
    carries(async () => ({ step: 'removal', went: 0, stayed: 0, ended: 'goes_on', because: 'no_answer' }));
    await aPass();
    expect(await runRows()).toMatchObject([{ status: 'succeeded', stats: { startingOver: 'removal', noAnswer: true } }]);
  });

  it('fails where the removal fails, with its row closed and what went in the audit log, and the next run goes on', async () => {
    const at = await confirmed();
    carries(async () => {
      await noteStartOverRemoved(of(), { of: at, kinds: { email: { goes: 2, alreadyGone: 0, stays: {}, after: 'b' } } });
      throw new Error('the server of the new account said no');
    });
    await expect(aPass()).rejects.toThrow();
    expect(await runRows()).toMatchObject([{ status: 'failed', finished: true, stats: { startingOver: 'removal', errors: 1 } }]);
    expect(await audited()).toMatchObject([{ action: 'start_over.removed', detail: { ended: 'failed', kinds: [{ domain: 'email', goes: 2 }] } }]);
    carries(async () => ({ step: 'removal', went: 1, stayed: 0, ended: 'goes_on' }));
    await aPass();
    expect((await runRows()).map(({ status }) => status)).toEqual(['failed', 'succeeded']);
    expect(fresh.size()).toBe(0);
  });

  it.each([
    ['it ended', { step: 'removal', went: 0, stayed: 0, ended: 'done' } as const],
    ['there is nothing to do', undefined],
  ])('fails where core says that %s and the books still ask for the same: else each next run would do it again', async (_what, answer) => {
    await confirmed();
    carries(async () => answer);
    await expect(aPass()).rejects.toThrow();
    expect((await runRows())[0]!.status).toBe('failed');
  });

  it('fails where the order still waits after a switch: it would hold a migration that somebody uses', async () => {
    await counted();
    await mailSwitchedOver();
    carries(async () => 'waits_for_its_owner');
    await expect(aPass()).rejects.toThrow();
  });

  it('closes the row of an attempt that was killed, and goes on with the order', async () => {
    await confirmed();
    await owner.query(
      `INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, started_at, stats, orchestrator_ref)
       VALUES ($1, $2, 'incremental', 'schedule', 'running', now() - interval '9 minutes', '{"startingOver":"removal"}', 'killed-0190a502')`, [TENANT, MAPPING]);
    carries(async () => ({ step: 'removal', went: 1, stayed: 0, ended: 'goes_on' }));
    await aPass('killed-0190a502');
    expect((await runRows()).map(({ status, stats }) => [status, stats.startingOver, stats.cutOff !== undefined])).toEqual([['failed', 'removal', true], ['succeeded', 'removal', false]]);
  });
});

describe('what core is handed', () => {
  it('opens each kind as its pass opens it, reads the old account with the same dependencies, and gives them back', async () => {
    const kinds: DiscoveryDomain[] = ['email', 'calendar', 'contact', 'task', 'file'];
    await order(kinds);
    carries(async ({ open }) => {
      for (const domain of kinds) {
        const opened = await open(domain);
        await opened.read(1234);
        expect([opened.target, opened.targetFolderPrefix]).toEqual([fresh, 'From before']);
        await opened.close();
      }
      return { step: 'count', went: 0, stayed: 0, ended: 'goes_on' };
    });
    await aPass();
    // Mail by the builder of its pass, and the others each by its own name: that is where a test's marker and an access that ended are.
    const builders = ['the pass of mail', 'calendar', 'contact', 'task', 'file'];
    expect([stand.opened, stand.closed]).toEqual([builders, builders]);
    const read = stand.read as [string, { source: unknown }, { until: number }][];
    expect(read.map(([domain, { source }, { until }]) => [domain, source === old, until])).toEqual(kinds.map((domain) => [domain, true, 1234]));
  });

  it('asks afresh whether anything has switched over, and why the run stops: never that the migration is paused', async () => {
    await order();
    await owner.query(`UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [MAPPING]);
    const said: unknown[] = [];
    carries(async ({ beforeEverySwitch, whyItStops }) => {
      const ask = async () => void said.push([await beforeEverySwitch(), await whyItStops!()]);
      await ask();
      await mailSwitchedOver();
      await ask();
      await owner.query('DELETE FROM path_lifecycle WHERE mapping_id = $1', [MAPPING]);
      await owner.query('UPDATE mailbox_mapping SET grant_withdrawn_at = now() WHERE id = $1', [MAPPING]);
      await ask();
      // The hold on everybody, which comes before an update. A pass goes on under it, and a removal does not.
      await owner.query(`INSERT INTO platform_pause (started_by) VALUES ('operator')`);
      await ask();
      await owner.query(`UPDATE platform_pause SET ended_at = now() WHERE ended_at IS NULL`);
      await owner.query(`INSERT INTO organisation_hold (tenant_id, started_by) VALUES ($1, 'operator')`, [TENANT]);
      await ask();
      await owner.query(`UPDATE tenant SET status = 'suspended' WHERE id = $1`, [TENANT]);
      await ask();
      return { step: 'count', went: 0, stayed: 0, ended: 'goes_on' };
    });
    await aPass();
    expect(said).toEqual([[true, null], [false, null], [true, 'grant_withdrawn'], [true, 'platform_held'], [true, 'organisation_held'], [true, 'organisation_closed']]);
  });
});

describe('an order that comes while a pass copies', () => {
  it('stops that pass after what it is copying, and nothing of the migration is called finished', async () => {
    letters(4, 40);
    // The pass asks why it stops every fifteen seconds. Here a moment after the first letter is a minute.
    const real = Date.now.bind(Date);
    let later = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => real() + later);
    const fetch = old.fetch.bind(old);
    let fetched = 0;
    old.fetch = async (item): Promise<RawMessage> => {
      fetched += 1;
      if (fetched === 1) {
        // The order alone: that the door pauses the migration as well is not what this is about.
        await order();
        later = 60_000;
      }
      return fetch(item);
    };
    expect(await aPass()).toMatchObject({ domains: { email: { stopped: 'halt', haltedBecause: 'starting_over' } } });
    expect(fresh.size()).toBeGreaterThan(0);
    expect(fresh.size()).toBeLessThan(40);
    expect(await rows('SELECT state FROM migration_status WHERE mapping_id = $M')).toEqual([{ state: 'in_progress' }]);
    expect((await lines()).join('\n')).toContain('because the migration is starting over');
  });
});

describe('what was copied once is not counted again', () => {
  it('counts what is new after a start over, and nothing of what comes back', async () => {
    await aPass();
    await startedOver(3 * A_LETTER);
    letters(4, 5);
    await aPass();
    expect(fresh.size()).toBe(5);
    expect(await metered()).toBe(5 * A_LETTER);
    expect(await bytesToCopyAgain(of())).toEqual({ email: 0 });
  });

  it('at the ceiling lets come back what there was, and holds what is more', async () => {
    await aPass();
    await owner.query('UPDATE bytes_moved SET bytes = $2 WHERE tenant_id = $1', [TENANT, 10 ** 13]);
    await startedOver(3 * A_LETTER);
    letters(4, 60);
    await aPass();
    // What was on its way when it got there comes too, as at the ceiling itself, and counts.
    const came = fresh.size();
    expect(came).toBeGreaterThanOrEqual(3);
    expect(came).toBeLessThan(15);
    expect(await metered()).toBe(10 ** 13 + (came - 3) * A_LETTER);
    expect((await lines()).join('\n')).toContain(`${60 - came} new item(s) wait at the organisation's data ceiling`);
    await aPass();
    expect(fresh.size(), 'and the next pass copies no more').toBe(came);
  });

  it('holds at the ceiling as ever where nothing was started over', async () => {
    await aPass();
    await owner.query('UPDATE bytes_moved SET bytes = $2 WHERE tenant_id = $1', [TENANT, 10 ** 13]);
    letters(4, 6);
    await aPass();
    expect(fresh.size()).toBe(3);
  });

  it('keeps what is left of it for the next pass, and the removal as it was', async () => {
    await aPass();
    await startedOver(5 * A_LETTER);
    await aPass();
    expect(await bytesToCopyAgain(of())).toEqual({ email: 2 * A_LETTER });
    expect(await metered()).toBe(3 * A_LETTER);
    expect((await of().cursors.get(asTenantId(TENANT), asMappingId(MAPPING), START_OVER_REMOVED_KEY))?.value).toContain('"bytes":5000');
  });

  it('takes nothing off where the meter cannot be written: both, or neither', async () => {
    await aPass();
    await startedOver(2 * A_LETTER);
    await owner.query('REVOKE INSERT, UPDATE ON bytes_moved FROM app_user');
    try {
      await expect(aPass()).rejects.toThrow();
    } finally {
      await owner.query('GRANT INSERT, UPDATE ON bytes_moved TO app_user');
    }
    expect(await bytesToCopyAgain(of())).toEqual({ email: 2 * A_LETTER });
  });
});

describe('the figures of a migration’s passes', () => {
  it('leave a run for an order out', async () => {
    await aPass();
    await order();
    carries(async () => ({ step: 'count', went: 0, stayed: 0, ended: 'goes_on' }));
    await aPass();
    expect(await runRows()).toHaveLength(2);
    const today = new Date().toISOString().slice(0, 10);
    expect(await withTenant(worker, TENANT, (tx) => deriveComputeForPeriod(tx, asTenantId(TENANT), today, today))).toMatchObject({ passCount: 1 });
  });
});
