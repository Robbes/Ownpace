// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION THAT STOPPED, ON THE PAGES OF ITS ORGANISATION (workplan 0030).
 *
 * *Needs you* counted queues, so a migration that only a person could start
 * again was not on it, and the Migrations list went on calling its mail *Kept
 * in step*. Since 2026-12-23 `GET /api/attention` lists it, and
 * `GET /api/migrations/progress` gives the cause that the list makes its word
 * *Failed* from (`lineStage`).
 *
 * `a-stopped-migration-needs-you.unit.test.ts` asks both over status rows it
 * writes out itself, on the in-process database, with the sign-in stood in for.
 * This has the rows the worker's own pass leaves, on a real PostgreSQL, and
 * asks the served API as `app_user`, signed in as the organisation's owner. The
 * mail and the digest say it from the same rows, and
 * `a-pass-that-tells-its-organisation-it-stopped.integration.test.ts` has those.
 *
 * Stood in for are the accounts: a data type's copy gets through, or meets a
 * sign-in that has ended, in Google's own words.
 *
 * Handed its database (`an-integration-test-is-handed-its-database`): it reads
 * `TEST_DATABASE_URL` and derives both roles' URLs from it.
 *
 * UUID family: 0030b2f0-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import type { JobRunnerPort } from '../../../worker/src/jobs/run-context.ts';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const urlWith = (change: (url: URL) => void): string => {
  const url = new URL(PG);
  change(url);
  return url.toString();
};
const JWT_SECRET = 'test-secret-for-integration-tests';

// Both programs read these when they are imported.
vi.stubEnv('JWT_SECRET', JWT_SECRET);
vi.stubEnv('APP_DATABASE_URL', urlWith((url) => Object.assign(url, { username: 'app_user', password: 'app_password' })));
vi.stubEnv('SYSTEM_DATABASE_URL', urlWith((url) => url.searchParams.set('options', '-c role=ownpace_system')));
// The Alpha has no data ceiling a pass would have to read.
vi.stubEnv('OWNPACE_STAGE', 'alpha');

/** The sign-in of the old account's mail has ended. Its calendar is another sign-in, and that one works. */
const mail = vi.hoisted(() => ({ signInEnded: false }));

vi.mock('@openmig/core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@openmig/core')>();
  const copied = { collectionsListed: 1, scanned: 2, created: 0, updated: 0, adopted: 0, skipped: 2 };
  return {
    ...core,
    runShadowPass: async () => {
      if (mail.signInEnded) throw core.withFailureSide('source', new Error('invalid_grant: Token has been expired or revoked.'));
      return copied;
    },
    runCalendarSync: async () => copied,
  };
});
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => {
  const opened = () => Promise.resolve({ close: () => Promise.resolve() });
  return {
    ...(await importOriginal<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
    buildDepsFromMapping: opened,
    buildDomainDepsFromMapping: opened,
  };
});

const { default: app } = await import('../index.ts');
const { seedMembership } = await import('../__tests__/seed-membership.ts');
const { runDeltaSyncRun } = await import('../../../worker/src/jobs/run-delta-sync.ts');

const P = '0030b2f0-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const MAPPING = `${P}31`;
const NAME = 'Old mail and calendar';

const request = supertest(app);
const owner = {
  Authorization: `Bearer ${jwt.sign({ sub: 'owner-0030b2f0', tenantId: TENANT, role: 'owner', email: 'owner@example.test' }, JWT_SECRET)}`,
};

/** A pass asks nothing of the runner it runs on. */
const NOTHING_ASKED: JobRunnerPort = {
  name: 'pg-boss',
  enqueue: () => Promise.reject(new Error('a pass enqueues nothing')),
  enqueueAndWait: () => Promise.reject(new Error('a pass waits for nothing')),
  verdict: () => Promise.reject(new Error('a pass asks after no run')),
  cancel: () => Promise.reject(new Error('a pass cancels no run')),
};

let pool: Pool;
let passes = 0;

/** One pass of the migration, as the worker's runner starts it. */
const aPass = () =>
  runDeltaSyncRun({ tenantId: TENANT, mappingId: MAPPING }, { runId: `0030b2f0-pass-${(passes += 1)}`, runner: NOTHING_ASKED });

async function ask(page: string): Promise<{ mappings: ReadonlyArray<Record<string, unknown>> }> {
  const answered = await request.get(page).set(owner);
  expect(answered.status, answered.text).toBe(200);
  // Why it failed is said by a cause of ours. The provider's words stay on the migration's own page.
  expect(answered.text).not.toContain('invalid_grant');
  return answered.body as { mappings: ReadonlyArray<Record<string, unknown>> };
}

/** The migrations on *Needs you*, each with the data types it is there for. */
const needsYou = async () => (await ask('/api/attention')).mappings.map(({ mappingId, name, failing }) => ({ mappingId, name, failing }));

/** What the Migrations list makes each data type's word from. */
const theList = async () => {
  const [line, ...others] = (await ask('/api/migrations/progress')).mappings;
  expect(others).toEqual([]);
  return Object.fromEntries(
    (line!.domains as ReadonlyArray<Record<string, unknown>>).map(({ domain, state, lastErrorCategory }) => [
      domain,
      lastErrorCategory === undefined ? state : `${state}: ${lastErrorCategory}`,
    ]),
  );
};

beforeAll(async () => {
  pool = new Pool({ connectionString: PG });
  await pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
  await pool.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'A migration that stopped', 'active')`, [TENANT]);
  await seedMembership(pool, TENANT, 'owner-0030b2f0');
  for (const [connection, box, role, kind] of [
    [`${P}11`, `${P}21`, 'source', 'gmail'],
    [`${P}12`, `${P}22`, 'target', 'nextcloud'],
  ]) {
    await pool.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1, $2, $3, $4, $4, '{}', 'connected')`,
      [connection, TENANT, role, kind],
    );
    await pool.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [box, TENANT, connection]);
  }
  await pool.query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, name, status) VALUES ($1, $2, $3, $4, $5, 'active')`,
    [MAPPING, TENANT, `${P}21`, `${P}22`, NAME],
  );
  await pool.query(
    `INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true), ($1, $2, 'calendar', true)`,
    [TENANT, MAPPING],
  );
}, 120_000);

afterAll(async () => {
  await pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
  await pool.end();
  vi.unstubAllEnvs();
});

describe('a migration whose mail stopped until somebody acts', () => {
  it('is on Needs you, and failed on the Migrations list, from the pass that failed to the one that got through', async () => {
    await aPass();
    expect(await needsYou()).toEqual([]);
    expect(await theList()).toEqual({ email: 'completed', calendar: 'completed' });

    mail.signInEnded = true;
    await expect(aPass()).rejects.toThrow(/^email sync failed \(auth_expired\)/);
    expect(await needsYou()).toEqual([{ mappingId: MAPPING, name: NAME, failing: ['email'] }]);
    expect(await theList()).toEqual({ email: 'failed: auth_expired', calendar: 'completed' });

    // Somebody signs in again.
    mail.signInEnded = false;
    await aPass();
    expect(await needsYou()).toEqual([]);
    expect(await theList()).toEqual({ email: 'completed', calendar: 'completed' });
  });
});
