// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ESTIMATE NO INVOICE MATCHED, RETIRED (0006 §X: an outside, read-only
 * check of 2026-12-01, RSK-01 F12; the owner decided on 2026-12-01 to retire
 * it).
 *
 * `POST /api/billing/estimate` priced projected usage by the price list
 * ADR-0014 retired (a base fee, per-GB storage and egress, per-hour compute),
 * at the rates `resolveTenantPricing` pinned for the organisation, and the
 * API's description said the number "matches the invoice they will get". No
 * invoice has been priced that way since the plans, and nothing in the web app
 * asked for an estimate. So it is gone, with what only it used:
 *  - the route answers 404, as any door the API does not have;
 *  - the description names no such path, nor the breakdown only it answered;
 *  - `@openmig/managed` exports no `resolveTenantPricing`.
 * The `tenant_pricing` table and its rows stay as they are: nothing here
 * touches data.
 */

import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import * as managed from '@openmig/managed';

const TENANT = '0006f120-e29b-41d4-a716-446655440001';

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    // An owner, who could read every other billing door: the 404 is the
    // door's absence, not a refusal of who knocked.
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'the-owner', userRole: 'owner' });
      next();
    },
  };
});

const { default: billingRoutes } = await import('./index.ts');

const app = express();
app.use(express.json());
app.use('/api/billing', billingRoutes);

describe('POST /api/billing/estimate, retired', () => {
  it('answers 404 to an owner, as a door the API does not have', async () => {
    const res = await request(app).post('/api/billing/estimate').send({ storageUsedGB: 1 });
    expect(res.status, JSON.stringify(res.body)).toBe(404);
  });

  it('is not in the API description, nor is the breakdown only it answered', () => {
    const doc = parse(readFileSync(join(import.meta.dirname, '..', '..', '..', 'docs', 'openapi.yaml'), 'utf8')) as {
      paths: Record<string, unknown>;
      components: { schemas: Record<string, unknown> };
    };
    expect(Object.keys(doc.paths)).not.toContain('/api/billing/estimate');
    expect(Object.keys(doc.components.schemas)).not.toContain('Cost');
  });

  it('took the agreed-price resolver with it: @openmig/managed exports none', () => {
    expect(Object.keys(managed)).not.toContain('resolveTenantPricing');
  });
});
