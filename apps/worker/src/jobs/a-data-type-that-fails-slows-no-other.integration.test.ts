// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DATA TYPE THAT KEEPS FAILING SLOWS NO OTHER (workplan 0143).
 *
 * A migration that only a person can put right is tried less and less often,
 * down to once a day. Until 2026-12-23 every pass that failed counted for that,
 * so a calendar whose sign-in had ended held back the mail beside it.
 * `a-migration-that-keeps-asking.unit.test.ts` holds what the tick reads, over
 * run rows it writes out itself, on the in-process database. This has the rows
 * written by the pass that leaves them, on a real PostgreSQL: the worker's own
 * run for `run-delta-sync` as `app_user`, under row security, and then the
 * tick's own run, as `ownpace_system`, which reads past it.
 *
 * Two migrations copy for the first time, so each is due a quarter of an hour
 * after its last pass began, and every pass of both fails:
 *
 *  - the one whose mail got through starts on that quarter of an hour, however
 *    often its calendar failed;
 *  - the one of which nothing got through waits an hour after its third pass;
 *  - and it is back on the quarter of an hour after one pass in which its mail
 *    got through, with its calendar failing as before.
 *
 * Stood in for are the accounts, the runner the tick asks, and the hours: time
 * passes by moving the run rows that far back.
 *
 * Handed its database (`an-integration-test-is-handed-its-database`): it reads
 * `TEST_DATABASE_URL`, derives both roles' URLs from it, sets them before the
 * two jobs are imported, and puts them back after. The database is shared, so
 * only this file's own two migrations are counted.
 *
 * UUID family: 0143f001-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Pool } from 'pg';
import type { JobRunnerPort, RunContext } from './run-context.ts';

/** The data types that get through the pass that runs now; every other meets a sign-in that has ended. */
const accounts = vi.hoisted(() => ({ letThrough: [] as readonly string[] }));

vi.mock('@openmig/core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@openmig/core')>();
  const copying = (domain: string) => async () => {
    if (!accounts.letThrough.includes(domain)) {
      throw core.withFailureSide('source', new Error('invalid_grant: Token has been expired or revoked.'));
    }
    return { collectionsListed: 1, scanned: 2, created: 0, updated: 0, adopted: 0, skipped: 2 };
  };
  return { ...core, runShadowPass: copying('email'), runCalendarSync: copying('calendar') };
});
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => {
  const opened = () => Promise.resolve({ close: () => Promise.resolve() });
  return {
    ...(await importOriginal<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
    buildDepsFromMapping: opened,
    buildDomainDepsFromMapping: opened,
  };
});

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const urlWith = (change: (url: URL) => void): string => {
  const url = new URL(PG);
  change(url);
  return url.toString();
};

const P = '0143f001-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
/** Its mail gets through in every pass. */
const MAIL_GOES_ON = `${P}31`;
/** Nothing of it gets through, until somebody signs in for its mail again. */
const NOTHING_GETS_THROUGH = `${P}32`;

const TICK_BEATS = ['managed-sync-tick', 'managed-sync-tick-pg-boss', 'managed-sync-tick-trigger'];

/** What the tick asked its runner to start, of this file's migrations. */
let started: string[] = [];
const runner: JobRunnerPort = {
  name: 'pg-boss',
  enqueue: async (_queue, payload) => {
    // A scan for a list made from an account names no migration (0188 §12); a tick starts none.
    if (payload.tenantId === TENANT && payload.mappingId !== undefined) started.push(payload.mappingId);
    return { runId: `${P}99` };
  },
  enqueueAndWait: () => Promise.reject(new Error('nothing waits for a pass')),
  verdict: async () => 'finished',
  cancel: async () => undefined,
};

type Job = (payload: unknown, context: RunContext) => Promise<unknown>;
let owner: Pool;
let runPass: Job;
let runTick: Job;
let passes = 0;

/** One pass of a migration, as the runner starts it. Its calendar never gets through, so the pass fails. */
async function aPass(mappingId: string, ...letThrough: string[]): Promise<void> {
  accounts.letThrough = letThrough;
  passes += 1;
  await expect(
    runPass({ tenantId: TENANT, mappingId }, { runId: `0143f001-pass-${passes}`, runner }),
  ).rejects.toThrow(/calendar sync failed \(auth_expired\)/);
}

async function whatTheTickStarts(): Promise<string[]> {
  started = [];
  await runTick({}, { runner });
  return started.sort();
}

const quartersOfAnHourPass = (quarters: number) =>
  owner.query(
    `UPDATE run SET started_at = started_at - $2::interval, finished_at = finished_at - $2::interval, created_at = created_at - $2::interval
      WHERE tenant_id = $1`,
    [TENANT, `${15 * quarters} minutes`],
  );

async function forgetTheRows(): Promise<void> {
  await owner.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
  // Another file's beat would make this file's ticks wait for a runner that is not there.
  await owner.query('DELETE FROM sync_tick_beat WHERE task = ANY($1)', [TICK_BEATS]);
}

beforeAll(async () => {
  owner = new Pool({ connectionString: PG });
  await forgetTheRows();
  await owner.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'One data type fails', 'active')`, [TENANT]);
  for (const [connection, role, kind] of [
    [`${P}11`, 'source', 'gmail'],
    [`${P}12`, 'target', 'nextcloud'],
  ]) {
    await owner.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1, $2, $3, $4, $4, '{}', 'connected')`,
      [connection, TENANT, role, kind],
    );
  }
  for (const [mapping, from, to] of [
    [MAIL_GOES_ON, `${P}21`, `${P}22`],
    [NOTHING_GETS_THROUGH, `${P}23`, `${P}24`],
  ]) {
    await owner.query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $3, $4, 'user'), ($2, $3, $5, 'user')`,
      [from, to, TENANT, `${P}11`, `${P}12`],
    );
    await owner.query(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, name, status) VALUES ($1, $2, $3, $4, 'copying', 'active')`,
      [mapping, TENANT, from, to],
    );
    await owner.query(
      `INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true), ($1, $2, 'calendar', true)`,
      [TENANT, mapping],
    );
  }

  vi.stubEnv('APP_DATABASE_URL', urlWith((url) => Object.assign(url, { username: 'app_user', password: 'app_password' })));
  vi.stubEnv('SYSTEM_DATABASE_URL', urlWith((url) => url.searchParams.set('options', '-c role=ownpace_system')));
  // Another file's due migrations may not take these ones' places under the caps.
  vi.stubEnv('MAX_PASSES_IN_FLIGHT', '100000');
  vi.stubEnv('MAX_PASSES_PER_ORGANISATION', '100000');
  // In the Alpha every tier runs at a paid tier's pace.
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  ({ runDeltaSyncRun: runPass } = await import('./run-delta-sync.ts'));
  ({ managedSyncTickRun: runTick } = await import('./managed-sync-tick.ts'));
}, 120_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  await forgetTheRows();
  await owner.end();
});

describe('the tick, over what the passes left', () => {
  it('starts a migration on its own time while one data type fails, and holds back one of which nothing gets through', async () => {
    for (const pass of [1, 2, 3]) {
      await aPass(MAIL_GOES_ON, 'email');
      await aPass(NOTHING_GETS_THROUGH);
      expect(await whatTheTickStarts(), `at once after pass ${pass}`).toEqual([]);
      await quartersOfAnHourPass(1);
      // Two failures in a row cost nothing; the third is the first rung.
      expect(await whatTheTickStarts(), `a quarter of an hour after pass ${pass}`).toEqual(
        pass < 3 ? [MAIL_GOES_ON, NOTHING_GETS_THROUGH] : [MAIL_GOES_ON],
      );
    }
    await quartersOfAnHourPass(2);
    expect(await whatTheTickStarts(), 'three quarters of an hour after the third').toEqual([MAIL_GOES_ON]);
    await quartersOfAnHourPass(1);
    expect(await whatTheTickStarts(), 'an hour after it').toEqual([MAIL_GOES_ON, NOTHING_GETS_THROUGH]);

    // Somebody signs in for its mail again. The calendar goes on failing.
    await aPass(NOTHING_GETS_THROUGH, 'email');
    await quartersOfAnHourPass(1);
    expect(await whatTheTickStarts(), 'a quarter of an hour after its mail got through').toEqual([MAIL_GOES_ON, NOTHING_GETS_THROUGH]);

    // What got through is not what the run history says: there each of these passes failed.
    const { rows } = await owner.query('SELECT status, count(*)::int AS passes FROM run WHERE tenant_id = $1 GROUP BY status', [TENANT]);
    expect(rows).toEqual([{ status: 'failed', passes }]);
  });
});
