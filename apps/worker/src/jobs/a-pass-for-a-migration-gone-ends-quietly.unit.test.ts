// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PASS FOR A MIGRATION THAT IS GONE ENDS QUIETLY (the owner, 2026-12-06, for
 * alpha.30).
 *
 * The sync tick queues a pass for a migration as soon as one is due, and a pass
 * that is queued has no run row yet. When the migration's owner deleted it
 * before the pass started, the pass opened its run row for a migration that no
 * longer existed: the insert failed at the row's reference to it
 * (`run_mapping_id_fkey`), so did each of the job's retries, and the plane was
 * left with a failed job for a migration nobody has any more. The managed smoke
 * met this first, as a race of its own, in E2E (managed) #659 and #661 (its
 * take-back now waits for the pass, #2332); the product had the same race.
 *
 * Now the pass asks, before it opens the run row, whether its migration is
 * still there, and ends without an error when it is not: no run row, no data
 * type started, and a caller that waited for it told that the migration no
 * longer runs. Deleted between that question and the insert, the insert's own
 * refusal is read the same way. Any other failure still fails the pass.
 *
 * Driven, not read, like `a-failed-type-ends-no-pass.unit.test.ts`: the task's
 * own run, over a real ledger (PGlite, the ledger's migrations), so the
 * reference that refuses the run row is the real one; only the five passes,
 * their builders and the first-copy email are stood in.
 *
 * Both cases that delete the migration failed before the change: the pass threw
 * the insert's refusal.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { createPgliteDb, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { setAppEventSink, type AppEvent } from '@openmig/shared';
import type { JobRunnerPort, RunContext } from './run-context.ts';
import { finalSyncReport, type DeltaSyncOutput } from './final-sync.ts';
import { aRunRowForAMigrationGone } from './stopping-a-pass.ts';

/** What the stand-ins below see and do, shared with the hoisted mocks. */
const stand = vi.hoisted(() => {
  const s = {
    /** The PGlite driver, handed to the task as its tenant pool. */
    driver: undefined as unknown,
    /** The data types whose passes were called, in order. */
    calls: [] as string[],
    /** Answer "still there" to the pass's question once, whatever the ledger holds: the read before a delete. */
    staleRead: false,
    /** How often the pass asked whether its migration is gone. */
    asked: 0,
  };
  const pass =
    (domain: string) =>
    async (): Promise<Record<string, number>> => {
      s.calls.push(domain);
      return { collectionsListed: 1, scanned: 0, created: 0, updated: 0, adopted: 0, skipped: 0 };
    };
  return { s, pass };
});

// The task opens its pool at import (`openTaskPools`); here it is the ledger below.
vi.mock('./task-pools.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./task-pools.ts')>()),
  openTaskPools: () => ({ tenant: stand.s.driver, end: () => Promise.resolve() }),
}));

// The five passes, scripted. Everything else of core is its own.
vi.mock('@openmig/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/core')>()),
  runContactSync: stand.pass('contact'),
  runCalendarSync: stand.pass('calendar'),
  runTaskSync: stand.pass('task'),
  runShadowPass: stand.pass('email'),
  runFileSync: stand.pass('file'),
}));

// Their builders, which would open a source and a target from stored access.
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
  buildDepsFromMapping: () => Promise.resolve({ close: () => Promise.resolve() }),
  buildDomainDepsFromMapping: () => Promise.resolve({ close: () => Promise.resolve() }),
}));

// The first-copy email reads managed tables this ledger does not carry.
vi.mock('./the-first-copy-email.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./the-first-copy-email.ts')>()),
  announceFirstCopy: () => Promise.resolve('not_yet'),
}));

// The question before the run row is the pass's own, unless a case reads it stale.
vi.mock('./stopping-a-pass.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./stopping-a-pass.ts')>();
  return {
    ...real,
    migrationIsGone: (...args: Parameters<typeof real.migrationIsGone>) => {
      stand.s.asked += 1;
      if (stand.s.staleRead) {
        stand.s.staleRead = false;
        return Promise.resolve(false);
      }
      return real.migrationIsGone(...args);
    },
  };
});

// UUID family 0230a5e1-…, unused elsewhere in the repo.
const P = '0230a5e1-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const CONNECTION = `${P}02`;
const SOURCE_MAILBOX = `${P}03`;
const TARGET_MAILBOX = `${P}04`;
const MAPPING = `${P}05`;

let driver: LedgerDriver;
let runPass: (payload: unknown, context: RunContext) => Promise<unknown>;

/** A pass asks nothing of the runner it runs on: each question it might ask fails the case. */
const NOTHING_ASKED: JobRunnerPort = {
  name: 'pg-boss',
  enqueue: () => Promise.reject(new Error('a pass enqueues nothing')),
  enqueueAndWait: () => Promise.reject(new Error('a pass waits for nothing')),
  verdict: () => Promise.reject(new Error('a pass asks after no run')),
  cancel: () => Promise.reject(new Error('a pass cancels no run')),
};
const events: AppEvent[] = [];

/** One statement, on a connection taken and given back (PGlite has one). */
async function query<R = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(text, params)).rows;
  } finally {
    conn.release();
  }
}

/** One pass of the migration, as the tick (or a final sync) starts it: what it returned, or what it threw. */
async function aPass(domains?: string[]): Promise<{ output?: unknown; thrown?: unknown }> {
  try {
    const output = await runPass(
      { tenantId: TENANT, mappingId: MAPPING, ...(domains ? { domains } : {}) },
      { runId: 'run_stand_in', runner: NOTHING_ASKED },
    );
    return { output };
  } catch (thrown) {
    return { thrown };
  }
}

/** The migration, as its owner made it: two data types selected. */
async function theMigration(): Promise<void> {
  await query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, mode)
     VALUES ($1, $2, $3, $4, 'active', 'mirror')`,
    [MAPPING, TENANT, SOURCE_MAILBOX, TARGET_MAILBOX],
  );
  for (const domain of ['email', 'calendar']) {
    await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [
      TENANT,
      MAPPING,
      domain,
    ]);
  }
}

/** Its owner deletes it: its selection with it. */
async function deleteTheMigration(): Promise<void> {
  await query(`DELETE FROM scope_selection WHERE mapping_id = $1`, [MAPPING]);
  await query(`DELETE FROM migration_status WHERE mapping_id = $1`, [MAPPING]);
  await query(`DELETE FROM mailbox_mapping WHERE id = $1`, [MAPPING]);
}

/** The organisation's run rows: a migration deleted leaves its old ones behind without it. */
async function runRows(): Promise<number> {
  const [row] = await query<{ n: number }>(`SELECT count(*)::int AS n FROM run WHERE tenant_id = $1`, [TENANT]);
  return row!.n;
}

beforeAll(async () => {
  driver = (await createPgliteDb({})).driver;
  await runMigrations({ driver, logger: () => {} });
  // The pass asks whether an operator holds the organisation, which the managed chain keeps (0143 T2d).
  await runManagedMigrations({ driver, logger: () => {} });

  await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'a migration deleted', 'active')`, [TENANT]);
  await query(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
     VALUES ($1, $2, 'source', 'imap', 'fixture', 'connected', '{}'::jsonb)`,
    [CONNECTION, TENANT],
  );
  for (const [id, ext] of [
    [SOURCE_MAILBOX, 'src'],
    [TARGET_MAILBOX, 'dst'],
  ] as const) {
    await query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address)
       VALUES ($1, $2, $3, $4, '<mailbox>')`,
      [id, TENANT, CONNECTION, ext],
    );
  }

  // Imported only now: the task takes its pool when it is imported.
  stand.s.driver = driver;
  ({ runDeltaSyncRun: runPass } = await import('./run-delta-sync.ts'));
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  stand.s.calls = [];
  stand.s.staleRead = false;
  stand.s.asked = 0;
  events.length = 0;
  setAppEventSink({ record: async (event) => void events.push(event) });
  // No data ceiling to read: the alpha's stage, as the tests of the first copy set it.
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  await query(`DELETE FROM run WHERE tenant_id = $1`, [TENANT]);
  await deleteTheMigration();
  await theMigration();
});

afterEach(() => {
  setAppEventSink(undefined);
  vi.unstubAllEnvs();
});

describe('a pass queued for a migration its owner then deleted', () => {
  it('ends without an error, opens no run row and starts no data type', async () => {
    await deleteTheMigration();

    const { output, thrown } = await aPass();

    expect(thrown).toBeUndefined();
    expect(output).toMatchObject({ success: true, tenantId: TENANT, mappingId: MAPPING, asked: [], domains: {} });
    expect((output as DeltaSyncOutput).stoppedBecause).toBe('no_longer_runs');
    expect(stand.s.calls).toEqual([]);
    expect(await runRows()).toBe(0);
    // Nothing failed, so nothing is reported as failing.
    expect(events.filter((e) => e.level === 'error')).toEqual([]);
  });

  it('ends the same way when the migration is deleted after the pass asked and before its run row', async () => {
    stand.s.staleRead = true;
    await deleteTheMigration();

    const { output, thrown } = await aPass();

    // The pass asked once and was told "still there"; the insert's refusal said otherwise.
    expect(stand.s.asked).toBe(1);
    expect(thrown).toBeUndefined();
    expect((output as DeltaSyncOutput).stoppedBecause).toBe('no_longer_runs');
    expect(stand.s.calls).toEqual([]);
    expect(await runRows()).toBe(0);
  });

  it('tells a final sync that asked for a data type that it did not finish', async () => {
    await deleteTheMigration();

    const { output, thrown } = await aPass(['email']);

    expect(thrown).toBeUndefined();
    const report = finalSyncReport(output as DeltaSyncOutput);
    expect(report.notFinished).toHaveLength(1);
    expect(report.notFinished[0]).toMatch(/^email was not reached, because /);
  });
});

describe('a migration still there', () => {
  it('still opens its run row and runs its data types, after asking once', async () => {
    const { output, thrown } = await aPass();

    expect(thrown).toBeUndefined();
    expect(stand.s.asked).toBe(1);
    expect(output).toMatchObject({ success: true });
    expect((output as DeltaSyncOutput).stoppedBecause).toBeUndefined();
    expect(stand.s.calls).toEqual(['calendar', 'email']);
    expect(await runRows()).toBe(1);
  });
});

describe('aRunRowForAMigrationGone: the run row refused for its migration, and nothing else', () => {
  /** The driver's error as node-postgres hands it, inside drizzle's. */
  const wrapped = (code: string, constraint: string): Error =>
    Object.assign(new Error('Failed query: insert into "run" …'), {
      cause: Object.assign(new Error('insert or update on table "run" violates foreign key constraint'), {
        code,
        constraint,
      }),
    });

  it('is the foreign key from the run row to its migration, under drizzle or bare', () => {
    expect(aRunRowForAMigrationGone(wrapped('23503', 'run_mapping_id_fkey'))).toBe(true);
    expect(aRunRowForAMigrationGone(wrapped('23503', 'run_mapping_id_fkey').cause)).toBe(true);
  });

  it('is not another foreign key, another refusal, or an error without a code', () => {
    expect(aRunRowForAMigrationGone(wrapped('23503', 'run_tenant_id_fkey'))).toBe(false);
    expect(aRunRowForAMigrationGone(wrapped('23505', 'run_mapping_id_fkey'))).toBe(false);
    expect(aRunRowForAMigrationGone(new Error('run_mapping_id_fkey'))).toBe(false);
    expect(aRunRowForAMigrationGone(undefined)).toBe(false);
    expect(aRunRowForAMigrationGone(null)).toBe(false);
  });

  it('reads no deeper than a few causes, so a cause that points back at its error ends', () => {
    const loop: Error & { cause?: unknown } = new Error('a loop');
    loop.cause = loop;
    expect(aRunRowForAMigrationGone(loop)).toBe(false);
  });
});
