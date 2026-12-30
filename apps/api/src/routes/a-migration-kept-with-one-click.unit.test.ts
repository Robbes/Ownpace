// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION KEPT WITH ONE CLICK, AS THE API ANSWERS IT (terms §8, *you answer
 * in one click*; workplan 0189 T21).
 *
 * On which migrations the question stands is the managed edition's rule and its
 * own test's business (`keep-or-finish.unit.test.ts`). Here the real routes run
 * over a real in-process ledger, both chains, as `app_user`: `GET
 * /api/attention` carries the question to every screen that draws it, and `POST
 * /api/migrations/:id/kept` takes the answer, once, from an owner or an admin.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { answerAgainFrom, MIGRATION_KEPT, runManagedMigrations } from '@openmig/managed';

// UUID family 0189c4e2-…, unused elsewhere in the repo.
const P = '0189c4e2-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const CONN = `${P}11`;
const BOX = `${P}21`;
const DONE_COPYING = `${P}31`;
const COPYING = `${P}32`;

const DAY = 24 * 60 * 60_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

let driver: LedgerDriver;
let role: string;

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'pat', userRole: role });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: attentionRoutes } = await import('./attention.ts');
const { default: migrationRoutes } = await import('./migrations/index.ts');
const app = express();
app.use('/api/attention', attentionRoutes);
app.use('/api/migrations', migrationRoutes);

async function sql<R = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(text, params)).rows;
  } finally {
    await conn.release();
  }
}

/** What the list says of this migration, asked as the app asks it. */
const listed = async (id: string) =>
  (await request(app).get('/api/attention?all=true')).body.mappings.find((m: { mappingId: string }) => m.mappingId === id);
const keep = (id: string) => request(app).post(`/api/migrations/${id}/kept`);
const answers = () => sql<{ actor: string }>('SELECT actor FROM audit_log WHERE action = $1', [MIGRATION_KEPT]);

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql(`INSERT INTO tenant (id, name) VALUES ($1,'fixture')`, [TENANT]);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','imap','fixture','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','a@example.org')`, [
    BOX,
    TENANT,
    CONN,
  ]);
  for (const [id, copiedAt] of [
    [DONE_COPYING, daysAgo(40)],
    [COPYING, null],
  ] as const) {
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name) VALUES ($1,$2,$3,'active','Gmail to Soverin')`, [
      id,
      TENANT,
      BOX,
    ]);
    await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'email',true)`, [TENANT, id]);
    await sql(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, updated_at) VALUES ($1,$2,'email','active',$3,$3)`,
      [TENANT, id, daysAgo(45)],
    );
    await sql(
      `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at, first_completed_at) VALUES ($1,$2,'email',$3,$4,$5)`,
      [TENANT, id, copiedAt ? 'completed' : 'in_progress', copiedAt ? new Date() : null, copiedAt],
    );
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  role = 'owner';
  vi.stubEnv('OWNPACE_STAGE', 'beta');
  await sql('DELETE FROM audit_log');
});

afterEach(() => vi.unstubAllEnvs());

describe('GET /api/attention', () => {
  it('carries the question, with why and since when, and nothing for one still being copied', async () => {
    const { keepOrFinish } = await listed(DONE_COPYING);
    expect(keepOrFinish).toEqual({ why: 'copied', since: expect.any(String) });
    expect(Math.round((Date.now() - Date.parse(keepOrFinish.since)) / DAY)).toBe(40);
    expect(await listed(COPYING)).not.toHaveProperty('keepOrFinish');
  });

  it('lists a migration for it alone, also to a caller who asks only for what wants somebody', async () => {
    const { body } = await request(app).get('/api/attention');
    expect(body.mappings.map((m: { mappingId: string }) => m.mappingId)).toEqual([DONE_COPYING]);
  });

  it('names the plan it counts for, where the month bills one', async () => {
    await sql(
      `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis) VALUES ($1,'tier','small',500,5,'pat','pick')`,
      [TENANT],
    );
    await sql(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by) VALUES ($1,'small',5,'pat')`, [TENANT]);
    expect((await listed(DONE_COPYING)).keepOrFinish.plan).toBe('small');
    vi.stubEnv('OWNPACE_STAGE', 'alpha');
    expect((await listed(DONE_COPYING)).keepOrFinish).not.toHaveProperty('plan');
    await sql('DELETE FROM tier_pick');
    await sql('DELETE FROM data_allowance');
  });
});

describe('POST /api/migrations/:mappingId/kept', () => {
  it('takes the answer, says when it is asked again, and the question is gone', async () => {
    const res = await keep(DONE_COPYING);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: DONE_COPYING, kept: true, askedAgainFrom: expect.any(String) });
    expect(res.body.askedAgainFrom.slice(0, 10)).toBe(answerAgainFrom(new Date()).toISOString().slice(0, 10));
    expect(await listed(DONE_COPYING)).not.toHaveProperty('keepOrFinish');
    expect(await answers()).toEqual([{ actor: 'pat' }]);
  });

  it('answers a second press with the same day, and writes nothing twice', async () => {
    const first = await keep(DONE_COPYING);
    const second = await keep(DONE_COPYING);
    expect(second.status).toBe(200);
    expect(second.body.kept).toBe(false);
    expect(second.body.askedAgainFrom.slice(0, 10)).toBe(first.body.askedAgainFrom.slice(0, 10));
    expect(await answers()).toHaveLength(1);
  });

  it('writes nothing where nobody asked', async () => {
    expect((await keep(COPYING)).body).toEqual({ id: COPYING, kept: false, askedAgainFrom: null });
    expect(await answers()).toEqual([]);
  });

  it('is an owner’s or an admin’s, as an order is: it confirms what a plan counts', async () => {
    role = 'admin';
    expect((await keep(DONE_COPYING)).status).toBe(200);
    await sql('DELETE FROM audit_log');
    role = 'somebody';
    expect((await keep(DONE_COPYING)).status).toBe(403);
    expect(await answers()).toEqual([]);
  });

  it('answers 404 for a migration this organisation does not have, and 400 for an id that is none', async () => {
    expect((await keep(`${P}99`)).status).toBe(404);
    expect([400, 404]).toContain((await keep('not-an-id')).status);
  });
});

/**
 * WITH A DAY ON IT (terms §8, the second commitment; the rule and its records
 * are `twelve-months.unit.test.ts`'s): the same question carries the day the
 * migration stops, *Keep* takes it away, and once it stopped the lists say so.
 */
describe('a year nobody confirmed', () => {
  const now = new Date();
  const FIRST_OF_NEXT_MONTH = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
  const asRecorded = (id: string, action: string, at = new Date()) =>
    sql(`INSERT INTO audit_log (tenant_id, actor, action, entity, detail, at) VALUES ($1,'system:twelve-months',$2,'mapping',$3::jsonb,$4)`, [
      TENANT,
      action,
      JSON.stringify({ mappingId: id, until: FIRST_OF_NEXT_MONTH }),
      at,
    ]);
  const inTheList = async (id: string) =>
    (await request(app).get('/api/migrations')).body.mappings.find((m: { id: string }) => m.id === id);
  const onItsPage = async (id: string) => (await request(app).get(`/api/migrations/${id}`)).body;

  beforeEach(async () => {
    await sql('UPDATE path_lifecycle SET first_activated_at = $1', [daysAgo(400)]);
    await sql(
      `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis, consented_at)
       VALUES ($1,'tier','small',500,5,'pat','pick',$2)`,
      [TENANT, daysAgo(400)],
    );
    await sql(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by, picked_at) VALUES ($1,'small',5,'pat',$2)`, [
      TENANT,
      daysAgo(400),
    ]);
  });
  afterEach(async () => {
    await sql('UPDATE path_lifecycle SET first_activated_at = $1', [daysAgo(45)]);
    await sql('DELETE FROM tier_pick');
    await sql('DELETE FROM data_allowance');
  });

  it('the question carries the day, also where something is left to do, and Keep takes it away', async () => {
    for (const id of [DONE_COPYING, COPYING]) await asRecorded(id, 'confirmation_due');
    expect((await listed(DONE_COPYING)).keepOrFinish).toEqual({
      why: 'copied',
      since: expect.any(String),
      plan: 'small',
      stopsFrom: FIRST_OF_NEXT_MONTH,
    });
    const { keepOrFinish } = await listed(COPYING);
    expect(keepOrFinish).toMatchObject({ why: 'a_year', plan: 'small', stopsFrom: FIRST_OF_NEXT_MONTH });
    expect(Math.round((Date.now() - Date.parse(keepOrFinish.since)) / DAY)).toBe(400);

    // Something is left to do in it, so nothing asks again before the next year is over.
    expect((await keep(COPYING)).body).toEqual({ id: COPYING, kept: true, askedAgainFrom: null });
    expect(await listed(COPYING)).not.toHaveProperty('keepOrFinish');
    expect(await answers()).toHaveLength(1);
  });

  it('one that stopped says so in the list and on its own page, until somebody starts it again', async () => {
    expect(await inTheList(DONE_COPYING)).not.toHaveProperty('stoppedUnconfirmed');
    expect(await onItsPage(DONE_COPYING)).not.toHaveProperty('stoppedUnconfirmed');
    await asRecorded(DONE_COPYING, 'migration_unconfirmed', new Date(Date.now() - 60_000));
    expect((await inTheList(DONE_COPYING)).stoppedUnconfirmed).toBe(FIRST_OF_NEXT_MONTH);
    expect((await onItsPage(DONE_COPYING)).stoppedUnconfirmed).toBe(FIRST_OF_NEXT_MONTH);
    expect(await inTheList(COPYING)).not.toHaveProperty('stoppedUnconfirmed');
    await sql(
      `INSERT INTO audit_log (tenant_id, actor, action, entity, detail) VALUES ($1,'pat','mapping.status','mapping',$2::jsonb)`,
      [TENANT, JSON.stringify({ mappingId: DONE_COPYING, from: 'paused', to: 'active', via: 'start' })],
    );
    expect(await inTheList(DONE_COPYING)).not.toHaveProperty('stoppedUnconfirmed');
  });
});
