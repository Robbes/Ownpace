// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION THAT WAITS FOR ANOTHER ONE SAYS SO (workplan 0190, 2027-01-02).
 *
 * While a migration that starts over takes its copies out of the new account, no other migration copies into it (`nothing-runs-while-it-starts-over.ts`,
 * ledger). Whoever looked at that other one saw a migration that runs and does not move, and *Sync now* said that a pass was on its way. So
 * its line says what it waits for, and *Sync now* does too. And nothing is shared there meanwhile: the folder can be one that goes.
 *
 * The real app over a real in-process ledger, as the serving role. Two migrations go to one new account, and a third goes to another.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { join } from 'node:path';
import type express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations, startOverOf, withTenant, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import {
  ANOTHER_STARTS_OVER, ANOTHER_STARTS_OVER_NOTHING_SHARED, answerStartOverPlaces, confirmStartOver, noteStartOverCounted, noteStartOverRemoved, orderStartOver, startOverOrdered, stopStartOver,
  type ProgressReport, type StartOverOf,
} from '@openmig/shared';
import { specChecker } from '../../__tests__/doors-that-start-work.ts';

// UUID family 0190a5d0-…, unused elsewhere in the repo.
const U = (n: string) => `0190a5d0-e29b-41d4-a716-4466554400${n}`;
const TENANT = U('01');
const [STARTS_OVER, WAITS, ELSEWHERE] = [U('31'), U('32'), U('33')];

let driver: LedgerDriver;
vi.mock('../../middleware/auth.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../middleware/auth.ts')>()),
  authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    Object.assign(req, { tenantId: TENANT, userId: 'robin', userRole: 'owner' });
    next();
  },
  getDbPool: () => driver,
}));
const queue = vi.hoisted(() => {
  process.env.SECRET_ENCRYPTION_KEY ??= '0190'.repeat(16);
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
  return { asked: [] as string[] };
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('../../__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), (taskId: string) => {
    queue.asked.push(taskId);
    return 'run-1';
  }),
);

const { app } = await import('../../index.ts');

async function sql(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    conn.release();
  }
}
const inTheBooks = <T>(work: (of: StartOverOf) => Promise<T>): Promise<T> => withTenant(driver, TENANT, (db) => work(startOverOf(db, TENANT, STARTS_OVER)));
const post = (mapping: string, path: string, body: object = {}) => request(app).post(`/api/migrations/${mapping}/${path}`).send(body);
/** Which of the three says on its line that it waits for another one. */
async function whoWaits(): Promise<string[]> {
  const res = await request(app).get('/api/migrations/progress').expect(200);
  const { mappings } = res.body as ProgressReport;
  expect(mappings).toHaveLength(3);
  return mappings.filter(({ waitsForAnother }) => waitsForAnother !== undefined).map(({ mappingId }) => mappingId);
}

const [AT, COUNTED_AT, ENDED_AT] = ['2027-01-02T10:00:00.000Z', '2027-01-02T10:05:00.000Z', '2027-01-02T11:00:00.000Z'].map((at) => new Date(at)) as [Date, Date, Date];
const ordered = () => inTheBooks((of) => orderStartOver(of, { kinds: ['file'] }, AT));
const counted = () => inTheBooks((of) => noteStartOverCounted(of, { of: AT.toISOString(), kinds: { file: { goes: 3, alreadyGone: 0, stays: {}, done: true } }, endedAt: COUNTED_AT.toISOString() }));
const confirmed = () => inTheBooks((of) => confirmStartOver(of, { countedAt: COUNTED_AT.toISOString(), goes: 3 }, COUNTED_AT));
async function itsCopiesGo(): Promise<void> {
  await ordered();
  await counted();
  await confirmed();
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql(`INSERT INTO tenant (id, name, status) VALUES ($1, 'two into one', 'active')`, [TENANT]);
  for (const [id, role, kind] of [['11', 'source', 'dropbox'], ['12', 'target', 'nextcloud']] as const)
    await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,$3,$4,'d','{}'::jsonb,'connected')`, [U(id), TENANT, role, kind]);
  for (const [id, connection, address] of [['21', '11', 'noor@old.example'], ['22', '11', 'noor@work.example'], ['23', '12', 'noor@new.example'], ['24', '12', 'sam@new.example']] as const)
    await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user',$4)`, [U(id), TENANT, U(connection), address]);
  for (const [id, from, to] of [[STARTS_OVER, '21', '23'], [WAITS, '22', '23'], [ELSEWHERE, '21', '24']] as const) {
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status) VALUES ($1,$2,$3,$4,$5)`, [id, TENANT, U(from), U(to), id === STARTS_OVER ? 'paused' : 'active']);
    await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'file',true)`, [TENANT, id]);
  }
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});
beforeEach(async () => {
  for (const said of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, said).mockImplementation(() => undefined);
  queue.asked.length = 0;
  await sql('DELETE FROM cursor');
  await sql('DELETE FROM run');
});

describe('while another migration takes its copies out of the same new account', () => {
  const checker = specChecker(join(import.meta.dirname, '..', '..', '..', 'docs', 'openapi.yaml'));
  const responseOf = (spec: string) => (checker as unknown as { responseSchema: (door: object, status: string) => { schema: Parameters<typeof checker.satisfies>[0] } }).responseSchema({ spec, method: 'post' }, '409').schema;

  it('*Sync now* says what it waits for, in both languages, and asks for no pass', async () => {
    await itsCopiesGo();
    const res = await post(WAITS, 'sync');
    expect([res.status, res.body]).toEqual([409, { ...ANOTHER_STARTS_OVER }]);
    expect(checker.satisfies(responseOf('/api/migrations/{mappingId}/sync'), res.body)).toBe(true);
    expect(queue.asked).toEqual([]);
    // One that goes to another account is asked about nothing.
    expect((await post(ELSEWHERE, 'sync')).status).toBe(202);
    expect(queue.asked).toEqual(['run-delta-sync']);
  });

  it.each([
    ['sharing/apply-all', '/api/migrations/{mappingId}/sharing/apply-all', {}],
    ['sharing/apply-folder', '/api/migrations/{mappingId}/sharing/apply-folder', { parentKey: 'work' }],
    [`sharing/${U('41')}/decision`, '/api/migrations/{mappingId}/sharing/{grantId}/decision', { action: 'apply' }],
  ])('nothing is shared there again: %s', async (path, spec, body) => {
    const before = await post(WAITS, path, body);
    expect(before.body).not.toMatchObject({ error: 'another_starts_over' });
    await itsCopiesGo();
    const res = await post(WAITS, path, body);
    expect([res.status, res.body]).toEqual([409, { ...ANOTHER_STARTS_OVER_NOTHING_SHARED }]);
    expect(checker.satisfies(responseOf(spec), res.body)).toBe(true);
  });

  it('a share that its owner made there by hand is ticked off as ever: that sends nothing to the new account', async () => {
    await itsCopiesGo();
    expect((await post(WAITS, `sharing/${U('41')}/decision`, { action: 'done' })).body).toMatchObject({ error: 'share_not_found' });
  });

  it('its line says so, and no other migration’s does', async () => {
    await itsCopiesGo();
    expect(await whoWaits()).toEqual([WAITS]);
  });

  it('from the confirmation on, and not while it is counted or waits for its owner, which can be for weeks', async () => {
    const said: Record<string, string[]> = {};
    for (const [step, does] of Object.entries({ ordered, counted, confirmed, ended: () => inTheBooks((of) => noteStartOverRemoved(of, { of: COUNTED_AT.toISOString(), kinds: {}, endedAt: ENDED_AT.toISOString() })) })) {
      await does();
      said[step] = await whoWaits();
    }
    expect(said).toEqual({ ordered: [], counted: [], confirmed: [WAITS], ended: [] });
  });

  it('and again while the folders go that somebody ticked at its end, and no longer once it was stopped', async () => {
    await itsCopiesGo();
    const places = [{ domain: 'file' as const, id: 'Photos', name: 'Photos' }];
    await inTheBooks((of) => noteStartOverRemoved(of, { of: COUNTED_AT.toISOString(), kinds: {}, endedAt: ENDED_AT.toISOString(), places: { removed: 0, asked: places } }));
    expect(await whoWaits()).toEqual([]);
    await inTheBooks((of) => answerStartOverPlaces(of, places, ENDED_AT));
    expect((await inTheBooks(startOverOrdered))?.places?.which).toHaveLength(1);
    expect(await whoWaits()).toEqual([WAITS]);
    await inTheBooks((of) => stopStartOver(of, ENDED_AT));
    expect(await whoWaits()).toEqual([]);
  });

  it('and for as long as a run of it still does, also where somebody pressed Stop meanwhile', async () => {
    await itsCopiesGo();
    await inTheBooks((of) => stopStartOver(of, ENDED_AT));
    const aRun = (status: string, startedAt: Date, step: string | null) =>
      sql(`INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, started_at, stats) VALUES ($1,$2,'incremental','schedule',$3,$4,$5)`, [TENANT, STARTS_OVER, status, startedAt, JSON.stringify(step ? { startingOver: step } : {})]);
    // None of these takes anything out now: one that only counted, one that is over, a pass, and one whose worker was killed long ago.
    await aRun('running', new Date(), 'count');
    await aRun('succeeded', new Date(), 'removal');
    await aRun('running', new Date(), null);
    await aRun('running', new Date(Date.now() - 3 * 3_600_000), 'removal');
    expect(await whoWaits()).toEqual([]);
    await aRun('running', new Date(), 'removal');
    expect(await whoWaits()).toEqual([WAITS]);
    expect((await post(WAITS, 'sync')).body).toMatchObject({ error: 'another_starts_over' });
  });

  it('one that is paused, or that starts over itself, says that instead', async () => {
    await itsCopiesGo();
    await sql(`UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [WAITS]);
    try {
      expect(await whoWaits()).toEqual([]);
      expect((await post(WAITS, 'sync')).body).toMatchObject({ error: 'paused' });
      await withTenant(driver, TENANT, (db) => orderStartOver(startOverOf(db, TENANT, WAITS), { kinds: ['file'] }, AT));
      expect(await whoWaits()).toEqual([]);
      expect((await post(WAITS, 'sync')).body).toMatchObject({ error: 'starting_over' });
    } finally {
      await sql(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [WAITS]);
    }
  });
});
