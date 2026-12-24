// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A GRANT THAT LANDS WHILE A HOLD IS ON (workplan 0153 T5 (b), 0143 T2d).
 *
 * A person's migration starts by itself once they have connected their account,
 * if their move was started before. During an operator's hold no pass may start,
 * so the grant then makes it active and the first tick after the lift starts
 * it. Until 2026-12-23 it stayed a draft for good, though the person's own page
 * said that it starts by itself.
 *
 * `start-when-granted.unit.test.ts` holds what a grant changes, on the
 * in-process database, with the queue stood in for. This is the whole way, on a
 * real PostgreSQL with a real pg-boss, by the served API as `app_user` and by
 * the worker's tick as `ownpace_system`: an operator holds the service, or that
 * one organisation, at its own door; the person types their password on their
 * link; the operator lifts it; and the tick comes by. What is asked is the
 * queue, which both write to.
 *
 * Only the server that judges the password is stood in for.
 *
 * WHY THE WORKER'S JOB IN A TEST OF THE API. The grant leaves a row and the tick
 * finds it, each in a program of its own, and a test of either alone is told
 * what the other would do.
 *
 * Handed its database (`an-integration-test-is-handed-its-database`): it reads
 * `TEST_DATABASE_URL` and derives both roles' URLs from it. The queue is in a
 * database of its own, made for this file and dropped after.
 *
 * UUID family: 0153f001-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { Express } from 'express';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { JOB_CATALOG, PgBossJobRunner } from '@openmig/scheduler/pg-boss';
import type { JobRunnerPort, RunContext } from '../../../../worker/src/jobs/run-context.ts';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const urlWith = (change: (url: URL) => void): string => {
  const url = new URL(PG);
  change(url);
  return url.toString();
};
const JOBS_DB = `grant_under_a_hold_${randomBytes(4).toString('hex')}`;
const JOBS_URL = urlWith((url) => Object.assign(url, { pathname: `/${JOBS_DB}` }));
const JWT_SECRET = 'test-secret-for-integration-tests';

// Both programs read these when they are imported.
vi.hoisted(() => {
  process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef'.repeat(4);
});
vi.stubEnv('JWT_SECRET', JWT_SECRET);
vi.stubEnv('WEB_URL', 'https://app.example.test');
vi.stubEnv('APP_DATABASE_URL', urlWith((url) => Object.assign(url, { username: 'app_user', password: 'app_password' })));
vi.stubEnv('SYSTEM_DATABASE_URL', urlWith((url) => url.searchParams.set('options', '-c role=ownpace_system')));
vi.stubEnv('JOBS_DATABASE_URL', JOBS_URL);
// Another file's due migrations may not take this one's place under the caps.
vi.stubEnv('MAX_PASSES_IN_FLIGHT', '100000');
vi.stubEnv('MAX_PASSES_PER_ORGANISATION', '100000');

/** The person's provider takes the password, whatever it is. */
vi.mock('@openmig/orchestration/probe-connection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/probe-connection')>()),
  probeSourceConnection: async () => ({ ok: true }),
}));
vi.mock('@openmig/orchestration/account-qualification', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/account-qualification')>()),
  qualifyAccount: async () => undefined,
}));

const { default: app } = await import('../../index.ts');
const { closeJobRunner } = await import('../../job-runner.ts');
const { clean, mint, person, setUp } = await import('../../__tests__/grant-link-real-servers-fixture.ts');
const { managedSyncTickRun } = await import('../../../../worker/src/jobs/managed-sync-tick.ts');
const { pgBossRunner } = await import('../../../../worker/src/runner/pg-boss-context.ts');

const P = '0153f001-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const ANNA = `${P}41`;
const OPERATOR = 'operator-subject-0153f001';

/** Anna's old mail and the new place, which the organisation connected itself. */
const OLD_MAIL = `${P}11`;
const NEW_PLACE = `${P}12`;
/** Anna's first migration: the owner started it, so their move was started. */
const STARTED = `${P}31`;

/** Three accounts of Anna's own, each with a migration that waits for its password. */
const WAITING = {
  withoutAHold: { account: `${P}13`, mapping: `${P}33`, address: 'anna.one@example.test' },
  whileTheServiceIsHeld: { account: `${P}14`, mapping: `${P}34`, address: 'anna.two@example.test' },
  whileTheirOrganisationIsHeld: { account: `${P}15`, mapping: `${P}35`, address: 'anna.three@example.test' },
} as const;

const TICK_BEATS = ['managed-sync-tick', 'managed-sync-tick-pg-boss', 'managed-sync-tick-trigger'];

const request = supertest(app);
const anna = person(app as Express);
const operator = {
  Authorization: `Bearer ${jwt.sign({ sub: OPERATOR, email: 'operator@example.test', email_verified: true }, JWT_SECRET)}`,
};

let owner: Pool;
let jobs: Pool;
let runner: ReturnType<typeof pgBossRunner>;

/** The passes on the queue for a migration. */
async function queued(mapping: string): Promise<number> {
  const { rows } = await jobs.query(
    `SELECT count(*)::int AS passes FROM pgboss.job WHERE name = 'run-delta-sync' AND data #>> '{payload,mappingId}' = $1`,
    [mapping],
  );
  return rows[0].passes;
}

/** One minute's tick, on the queue the worker's own runs are handed. */
const theTickComesBy = () => managedSyncTickRun({}, { runner: runner.port as JobRunnerPort } satisfies RunContext);

const statusOf = async (mapping: string) =>
  (await owner.query('SELECT status FROM mailbox_mapping WHERE id = $1', [mapping])).rows[0]?.status as string;

/** Anna opens a link of theirs and types the password of one account. */
async function annaConnects(address: string): Promise<void> {
  const { token } = await mint(owner, TENANT, ANNA);
  const card = (await anna.cards(token)).find((c) => c.account === address);
  expect(card, `the link asks for ${address}`).toBeDefined();
  const typed = await anna.put(token, card!.ref, 'typed-on-the-link');
  expect(typed.status, typed.text).toBe(200);
}

async function forgetTheRows(): Promise<void> {
  await clean(owner, TENANT);
  await owner.query('DELETE FROM platform_pause WHERE started_by = $1', [OPERATOR]);
  await owner.query('DELETE FROM support_read WHERE operator_user_id = $1', [OPERATOR]);
  await owner.query('DELETE FROM platform_operator WHERE user_id = $1', [OPERATOR]);
  // Another file's beat would make this file's ticks wait for a runner that is not there.
  await owner.query('DELETE FROM sync_tick_beat WHERE task = ANY($1)', [TICK_BEATS]);
}

beforeAll(async () => {
  owner = new Pool({ connectionString: PG });
  await forgetTheRows();
  await owner.query('INSERT INTO platform_operator (user_id, email) VALUES ($1, $2)', [OPERATOR, 'operator@example.test']);
  const waiting = Object.values(WAITING);
  await setUp(owner, {
    tenant: TENANT,
    accounts: [
      { id: OLD_MAIL, role: 'source', kind: 'imap', config: { type: 'imap' }, creds: { username: 'anna@example.test', password: 'x' }, address: 'anna@example.test', connected: true },
      { id: NEW_PLACE, role: 'target', kind: 'soverin', config: { type: 'soverin' }, creds: { username: 'anna@example.test', password: 'x' }, address: 'anna@example.test', connected: true },
      ...waiting.map(({ account, address }) => ({
        id: account,
        role: 'source' as const,
        kind: 'apple',
        config: { type: 'apple', user: address },
        creds: { username: address },
        address,
      })),
    ],
    people: [[ANNA, 'Anna']],
    migrations: [
      [STARTED, OLD_MAIL, NEW_PLACE, ['email'], ANNA],
      ...waiting.map(({ account, mapping }) => [mapping, account, NEW_PLACE, ['email'], ANNA] as const),
    ],
  });
  await owner.query(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [STARTED]);
  await owner.query(
    `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1, $2, 'email', 'active', now())`,
    [TENANT, STARTED],
  );

  await owner.query(`CREATE DATABASE ${JOBS_DB}`);
  jobs = new Pool({ connectionString: JOBS_URL, max: 1 });
  await jobs.query('CREATE SCHEMA pgboss');
  // A worker's start installs the queues; this one is stopped before it works any.
  const worker = new PgBossJobRunner({ connectionString: JOBS_URL, schema: 'pgboss' });
  await worker.start(JOB_CATALOG);
  await worker.stop({ graceful: false });
  runner = pgBossRunner();
}, 120_000);

afterAll(async () => {
  await runner?.close();
  await closeJobRunner();
  await jobs?.end();
  await owner.query(`DROP DATABASE IF EXISTS ${JOBS_DB}`);
  await forgetTheRows();
  await owner.end();
  vi.unstubAllEnvs();
});

describe('a person connects their account, and their move was started before', () => {
  it('starts its first pass at once while nothing is held, so the cases below mean something', async () => {
    const { address, mapping } = WAITING.withoutAHold;
    await annaConnects(address);
    expect(await statusOf(mapping)).toBe('active');
    expect(await queued(mapping)).toBe(1);
  });

  it.each([
    ['the whole service', '/api/platform-pause', WAITING.whileTheServiceIsHeld],
    ['their organisation alone', `/api/support/tenants/${TENANT}/hold`, WAITING.whileTheirOrganisationIsHeld],
  ])('while an operator holds %s, makes it active and starts no pass; the first tick after the lift does, once', async (_held, door, { address, mapping }) => {
    const held = await request.post(door).set(operator).send({ message: 'We kijken iets na.' });
    expect(held.status, held.text).toBe(201);
    try {
      expect(await statusOf(mapping)).toBe('paused');
      await annaConnects(address);
      expect(await statusOf(mapping), 'the grant started it').toBe('active');
      expect(await queued(mapping), 'the grant asked for no pass').toBe(0);
      await theTickComesBy();
      expect(await queued(mapping), 'nor did the tick').toBe(0);
    } finally {
      const lifted = await request.delete(door).set(operator);
      expect(lifted.status, lifted.text).toBe(200);
    }
    expect(await queued(mapping), 'the lift itself starts nothing').toBe(0);
    await theTickComesBy();
    expect(await queued(mapping)).toBe(1);
  });
});
