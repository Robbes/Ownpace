// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * BILLING'S REFUSALS IN THE ONE SHAPE (workplan 0182 T3, group 2): the
 * refusals of `/api/billing` that no test of a door's own reads, over a real
 * database with every migration applied.
 *
 *  - every route refuses a request with no organisation on it: 401
 *    `not_signed_in`, where `error` said `Unauthorized`. `authenticate` names
 *    one on every request it lets through, so only a route reached without it
 *    answers this;
 *  - an invoice or a payment method the organisation does not have is not
 *    found: 404 `invoice_not_found` and `payment_method_not_found`, where
 *    `error` said `Not found`;
 *  - a payment method sent in a form the route does not take is
 *    `invalid_body`, where `error` said `Validation error`: its issues summed
 *    up as `message`, and kept as `details`.
 *
 * Each answers `error`, a code, and `message`, the sentence, as the writer
 * writes them (`write-refusal.ts`). The doors' own refusals are held by their
 * own tests here (a yes, a pick, a year, a withdrawal, the invoice details,
 * the VAT check, an invoice's document and its payment). An id that is no
 * UUID never reaches a route: `an-id-that-is-no-uuid.ts` answers it, and its
 * own test holds that.
 *
 * UUID family 01820200-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';

const TENANT = '01820200-e29b-41d4-a716-446655440001';
/** An invoice and a payment method nobody has. */
const NO_INVOICE = '01820200-e29b-41d4-a716-446655440101';
const NO_METHOD = '01820200-e29b-41d4-a716-446655440201';

let driver: LedgerDriver;
/** The organisation `authenticate` names; none for the 401. */
let tenant: string | undefined = TENANT;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: tenant, userId: 'the-owner', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: billingRoutes } = await import('./index.ts');

const app = express();
app.use(express.json());
app.use('/api/billing', billingRoutes);

/** As the owner: PGlite's raw connection bypasses row security, for seeding. */
async function owner(sql: string, params: unknown[] = []) {
  const conn = await driver.acquire();
  try {
    return await conn.query(sql, params);
  } finally {
    await conn.release();
  }
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await owner(`INSERT INTO tenant (id, name) VALUES ($1, 'Refusals BV')`, [TENANT]);
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

afterEach(() => {
  tenant = TENANT;
});

/** Every route of `/api/billing`, by method and path, with a body where it takes one. */
const ROUTES: ReadonlyArray<readonly ['get' | 'post' | 'put' | 'patch', string, object?]> = [
  ['get', '/api/billing/usage'],
  ['get', '/api/billing/usage/history'],
  ['get', '/api/billing/ceiling'],
  ['post', '/api/billing/ceiling/yes', { choice: 'move_up', tierId: 'small', priceEur: 5 }],
  ['get', `/api/billing/paths?starting=${NO_INVOICE}`],
  ['post', '/api/billing/paths/yes', { tierId: 'small', priceEur: 5 }],
  ['get', '/api/billing/pick'],
  ['post', '/api/billing/pick', { tierId: 'small', priceEur: 5 }],
  ['get', '/api/billing/year'],
  ['post', '/api/billing/year', { tierId: 'small', yearCents: 3000, yearsBefore: 0 }],
  ['get', '/api/billing/withdrawal'],
  ['post', '/api/billing/withdrawal', { name: 'Sam de Vries', confirmTo: 'sam@example.invalid' }],
  ['get', '/api/billing/party'],
  ['put', '/api/billing/party', { name: 'Sam de Vries', addressLine1: 'Dorpsstraat 1', postalCode: '1234 AB', city: 'Ons Dorp', countryCode: 'NL' }],
  ['post', '/api/billing/party/check-vat'],
  ['get', '/api/billing/invoices'],
  ['get', `/api/billing/invoices/${NO_INVOICE}`],
  ['get', `/api/billing/invoices/${NO_INVOICE}/pdf`],
  ['post', `/api/billing/invoices/${NO_INVOICE}/pay`],
  ['get', '/api/billing/payment-methods'],
  ['post', '/api/billing/payment-methods', { type: 'card' }],
  ['patch', `/api/billing/payment-methods/${NO_METHOD}/default`],
];

describe('a request with no organisation on it', () => {
  for (const [method, path, body] of ROUTES) {
    it(`${method.toUpperCase()} ${path}: 401 not_signed_in, in the one shape`, async () => {
      tenant = undefined;
      const asked = request(app)[method](path);
      const res = await (body === undefined ? asked : asked.send(body));
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: 'not_signed_in', message: 'Tenant ID required' });
    });
  }

  it('names every route the router has, so a new one cannot be left out', () => {
    const stack = (billingRoutes as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }> })
      .stack;
    const routed = stack.flatMap((layer) =>
      layer.route ? Object.keys(layer.route.methods).map((m) => `${m} /api/billing${layer.route!.path}`) : [],
    );
    const named = ROUTES.map(([method, path]) =>
      `${method} ${path.split('?')[0]!.replace(NO_INVOICE, ':invoiceId').replace(NO_METHOD, ':paymentMethodId')}`,
    );
    expect([...named].sort()).toEqual([...routed].sort());
  });
});

describe('what the organisation does not have', () => {
  it('an invoice: 404 invoice_not_found', async () => {
    const res = await request(app).get(`/api/billing/invoices/${NO_INVOICE}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'invoice_not_found', message: 'Invoice not found' });
  });

  it('a payment method made the default: 404 payment_method_not_found', async () => {
    const res = await request(app).patch(`/api/billing/payment-methods/${NO_METHOD}/default`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'payment_method_not_found', message: 'Payment method not found' });
  });
});

describe('a payment method in a form the route does not take', () => {
  it('is invalid_body: its issues summed up as message, and kept as details', async () => {
    const res = await request(app).post('/api/billing/payment-methods').send({ type: 'cheque', expiryMonth: 'May' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'invalid_body',
      message: expect.any(String),
      details: [expect.objectContaining({ path: ['type'] }), expect.objectContaining({ path: ['expiryMonth'] })],
    });
    expect(res.body.message).toBe(res.body.details.map((issue: { message: string }) => issue.message).join(' '));
    expect((await owner('SELECT count(*)::int AS n FROM payment_method')).rows[0]).toEqual({ n: 0 });
  });
});
