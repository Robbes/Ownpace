// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THREE ANSWERS THAT THE DESCRIPTION LEFT OUT (workplan 0178 T7).
 *
 * `docs/openapi.yaml` says what each operation answers, and the scan of the
 * running API holds every answer against it. Three right answers were not in
 * it: the report of a migration that was never checked (`never-run`, which has
 * no `startedAt`), a press on *Run the check* while a check is under way
 * (`200`, where only a `202` was named), and what a group of failures was
 * chosen by, which was described with an `action` that the answer has beside it.
 *
 * Asked here through the real routes over a real in-process ledger (PGlite).
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { M, specChecker } from '../../__tests__/doors-that-start-work.ts';

// UUID family 0178a702-…, unused elsewhere in the repo.
const TENANT = '0178a702-e29b-41d4-a716-446655440001';
const CONN = '0178a702-e29b-41d4-a716-446655440011';
const BOX = '0178a702-e29b-41d4-a716-446655440021';
const MAPPING = '0178a702-e29b-41d4-a716-446655440031';

const CHECKER = specChecker(join(import.meta.dirname, '..', '..', '..', 'docs', 'openapi.yaml'));

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'pat', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: migrationRoutes } = await import('./index.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);

async function sql(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
}

/** Whether the description has this answer: its status, and the body under it. */
function described(path: string, method: 'get' | 'post', res: { status: number; body: unknown }): boolean {
  const door = { spec: `${M}/${path}`, method } as unknown as Parameters<typeof CHECKER.responseSchema>[0];
  return CHECKER.satisfies(CHECKER.responseSchema(door, String(res.status)).schema, res.body);
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'described']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','google','g','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','m@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  await sql(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`,
    [MAPPING, TENANT, BOX],
  );
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

describe('an answer that the description has', () => {
  it('a migration that was never checked, and a press while a check is under way', async () => {
    const before = await request(app).get(`/api/migrations/${MAPPING}/verify/report`);
    expect(before.status).toBe(200);
    expect(before.body).toEqual({ state: 'never-run' });
    expect(described('verify/report', 'get', before)).toBe(true);

    await sql(`INSERT INTO verification_run (tenant_id, mapping_id, state) VALUES ($1,$2,'running')`, [TENANT, MAPPING]);
    const joined = await request(app).post(`/api/migrations/${MAPPING}/verify/start`).send({});
    expect(joined.status).toBe(200);
    expect(joined.body).toEqual({ started: false, report: { state: 'running', startedAt: expect.any(String) } });
    expect(described('verify/start', 'post', joined)).toBe(true);
  });

  it.each([
    [{ domain: 'email' }],
    [{ category: 'network' }],
    [{ errorContains: 'MKCOL' }],
    [{ domain: 'file', category: 'target_full', errorContains: '(50%)' }],
  ])('a group of failures chosen by %j', async (match) => {
    const res = await request(app).post(`/api/migrations/${MAPPING}/failures`).send({ action: 'retry', ...match });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', action: 'retry', matched: 0, match });
    expect(res.body.match).not.toHaveProperty('action');
    expect(described('failures', 'post', res)).toBe(true);
  });

  // An object need not have a text, and making one of it was a fault of ours (2027-01-02).
  it.each(['action', 'domain', 'category', 'errorContains'])('a group where %s is no text, which is refused', async (field) => {
    const sent = { action: 'retry', domain: 'email', [field]: { toString: 1 } };
    const res = await request(app).post(`/api/migrations/${MAPPING}/failures`).send(sent);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: expect.stringMatching(/^unknown_|^invalid_body$/), message: expect.any(String) });
    expect(described('failures', 'post', res)).toBe(true);
  });
});
