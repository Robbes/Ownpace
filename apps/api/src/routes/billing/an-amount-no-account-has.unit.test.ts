// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN AMOUNT NO ACCOUNT HAS (workplan 0178, the running API's scan,
 * 2026-11-29).
 *
 * `POST /api/billing/estimate` priced whatever number it was given. Below
 * zero, it answered an estimate below zero. So far past any account's that the
 * sum overflows, above zero or below it, it answered 200 with no total at all:
 * `null`, which is what JSON makes of an endless number. Neither is usage
 * anyone has. It refuses both now, with the API's validation 400, and prices
 * every amount it takes to a whole number of cents:
 *  - an amount below zero, in each of the four, is refused;
 *  - an amount past the most an estimate takes, and one too large for JSON's
 *    numbers, is refused;
 *  - nothing, an ordinary month and the most an estimate takes are priced, to
 *    a whole number of cents;
 *  - the description names the same bounds.
 *
 * Over a real database with every migration applied, as the route reads the
 * tenant's agreed prices. UUID family 0178e500-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';

const TENANT = '0178e500-e29b-41d4-a716-446655440001';

/** A billion GB, hours or syncs: past any account's, and still priced to the cent. */
const THE_MOST = 1_000_000_000;

const AMOUNTS = ['storageUsedGB', 'egressGB', 'computeHours', 'syncCount'] as const;

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'the-owner', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: billingRoutes } = await import('./index.ts');

const app = express();
app.use(express.json());
app.use('/api/billing', billingRoutes);

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  // As the owner: PGlite's raw connection bypasses row security, for seeding.
  const conn = await driver.acquire();
  try {
    await conn.query(`INSERT INTO tenant (id, name) VALUES ($1, 'Jansen thuis')`, [TENANT]);
  } finally {
    await conn.release();
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

const estimate = (body: object) => request(app).post('/api/billing/estimate').send(body);

/** Refused as the API refuses what its validation does not take: the amount named. */
function refused(res: request.Response, amount: string) {
  expect(res.status, JSON.stringify(res.body)).toBe(400);
  expect(res.body.error).toBe('Validation error');
  expect(res.body.details.map((d: { path: unknown[] }) => d.path)).toContainEqual([amount]);
}

/** Priced: every part, and the estimate, a whole number of cents. */
function priced(res: request.Response) {
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  for (const [part, cents] of Object.entries(res.body.breakdown as Record<string, unknown>)) {
    expect(Number.isSafeInteger(cents), `${part} is ${String(cents)}`).toBe(true);
  }
  expect(res.body.estimate).toBe(res.body.breakdown.total);
}

describe('an amount below zero', () => {
  it.each(AMOUNTS)('in %s is refused, not priced below zero', async (amount) => {
    refused(await estimate({ [amount]: -1 }), amount);
  });
});

describe('an amount past any account', () => {
  it.each(AMOUNTS)('in %s, past the most an estimate takes, is refused', async (amount) => {
    refused(await estimate({ [amount]: THE_MOST + 1 }), amount);
  });

  it('so far past that the sum overflows, above zero or below it, is refused, not answered with no total', async () => {
    // Two of the amounts the scan sent, one each way.
    refused(await estimate({ computeHours: 3.595386269724632e307 }), 'computeHours');
    refused(await estimate({ storageUsedGB: -1.7976931348623155e308 }), 'storageUsedGB');
  });

  it("too large for JSON's numbers, which the body parser reads as endless, is refused", async () => {
    const res = await request(app)
      .post('/api/billing/estimate')
      .set('Content-Type', 'application/json')
      .send('{"egressGB": 1e400}');
    refused(res, 'egressGB');
  });
});

describe('an amount an account can have', () => {
  it('none at all is priced: the base fee and its tax', async () => {
    const res = await estimate({});
    priced(res);
    expect(res.body.breakdown).toMatchObject({ storage: 0, egress: 0, compute: 0 });
  });

  it('an ordinary month is priced above zero', async () => {
    const res = await estimate({ storageUsedGB: 100, egressGB: 50, computeHours: 20, syncCount: 3 });
    priced(res);
    expect(res.body.estimate).toBeGreaterThan(res.body.breakdown.baseFee);
  });

  it('the most an estimate takes, in all four, is still priced to the cent', async () => {
    priced(await estimate(Object.fromEntries(AMOUNTS.map((amount) => [amount, THE_MOST]))));
  });
});

describe('the description', () => {
  it('names the same bounds, on all four amounts', () => {
    type TheDoor = {
      post: { requestBody: { content: { 'application/json': { schema: { properties: Record<string, unknown> } } } } };
    };
    const doc = parse(readFileSync(join(import.meta.dirname, '..', '..', '..', 'docs', 'openapi.yaml'), 'utf8')) as {
      paths: { '/api/billing/estimate': TheDoor };
    };
    const props = doc.paths['/api/billing/estimate'].post.requestBody.content['application/json'].schema.properties;
    expect(Object.keys(props).sort()).toEqual([...AMOUNTS].sort());
    for (const amount of AMOUNTS) {
      expect(props[amount], amount).toMatchObject({ type: 'number', minimum: 0, maximum: THE_MOST });
    }
  });
});
