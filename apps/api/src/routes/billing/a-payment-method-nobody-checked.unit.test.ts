// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PAYMENT METHOD NOBODY CHECKED, RETIRED (0006 §AD: an outside, read-only
 * check of 2026-12-20, RSK-01).
 *
 * `POST /api/billing/payment-methods` stored what the request said as an
 * active payment method: a type, a brand, four digits, a Mollie id or one made
 * up from the clock, and nobody asked Mollie whether any of it was so. No
 * screen called it (the page dropped its Add button in 0039 T4, because the
 * Mollie flow it needs is not built), and nothing charges a stored method. It
 * could only put a card that does not exist on an organisation's own Billing
 * card. So it is gone, the way §X F12 retired the estimate:
 *  - an owner's POST answers the API's 404 for an address with nothing at it,
 *    `route_not_found`, and writes nothing;
 *  - the list and making a method the default answer as they did;
 *  - the description names no POST on the path.
 *
 * Through the real app, so the 404 is the one `index.ts` mounts after every
 * `/api` router, over PGlite with both migration chains, as an owner.
 * UUID family 0006ad02-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import type express from 'express';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';

const TENANT = '0006ad02-e29b-41d4-a716-446655440001';
const METHOD = '0006ad02-e29b-41d4-a716-446655440101';

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    // An owner, who may write every billing door there is: the 404 is the
    // door's absence, not a refusal of who knocked.
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'the-owner', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

vi.stubEnv('DATABASE_URL', '');
vi.stubEnv('APP_DATABASE_URL', '');

const { app } = await import('../../index.ts');

/** As the owner: PGlite's raw connection bypasses row security, for seeding and counting. */
async function owner(sql: string, params: unknown[] = []) {
  const conn = await driver.acquire();
  try {
    return await conn.query(sql, params);
  } finally {
    await conn.release();
  }
}

async function methodsStored(): Promise<number> {
  const { rows } = await owner('SELECT count(*)::int AS n FROM payment_method WHERE tenant_id = $1', [TENANT]);
  return (rows[0] as { n: number }).n;
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await owner(`INSERT INTO tenant (id, name) VALUES ($1, 'Nobody Checked BV')`, [TENANT]);
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

describe('POST /api/billing/payment-methods, retired', () => {
  it("answers an owner's add with the 404 of an address with nothing at it, and writes nothing", async () => {
    const res = await request(app)
      .post('/api/billing/payment-methods')
      .send({ type: 'card', brand: 'visa', last4: '4242', mollieId: 'mdt_made_up' });
    expect(res.status, JSON.stringify(res.body)).toBe(404);
    expect(res.body).toEqual({ error: 'route_not_found', message: 'There is nothing at this address.' });
    expect(await methodsStored()).toBe(0);
  });

  it('is not in the API description, while the list and the default are', () => {
    const doc = parse(readFileSync(join(import.meta.dirname, '..', '..', '..', 'docs', 'openapi.yaml'), 'utf8')) as {
      paths: Record<string, Record<string, unknown>>;
    };
    expect(Object.keys(doc.paths['/api/billing/payment-methods'] ?? {})).toEqual(['get']);
    expect(Object.keys(doc.paths['/api/billing/payment-methods/{paymentMethodId}/default'] ?? {})).toContain('patch');
  });
});

describe('what stays', () => {
  it('the list still lists what is stored', async () => {
    await owner(
      `INSERT INTO payment_method (id, tenant_id, mollie_id, type, brand, last_four)
       VALUES ($1, $2, 'mdt_0006ad02', 'card', 'Visa', '4242')`,
      [METHOD, TENANT],
    );
    const res = await request(app).get('/api/billing/payment-methods');
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.paymentMethods).toEqual([
      expect.objectContaining({ id: METHOD, tenantId: TENANT, mollieId: 'mdt_0006ad02', lastFour: '4242', isDefault: false }),
    ]);
  });

  it('making a stored method the default still works', async () => {
    const res = await request(app).patch(`/api/billing/payment-methods/${METHOD}/default`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.paymentMethod).toEqual(expect.objectContaining({ id: METHOD, isDefault: true }));
    expect(await methodsStored()).toBe(1);
  });
});
