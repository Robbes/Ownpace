// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE FINISH PAGE'S TWO CHECKS AND THE DESTINATION'S SPACE, REFUSED IN THE
 * ONE SHAPE (workplan 0182 T3, group 1).
 *
 * `finish-checks-routes.ts` and `destination-space-route.ts` refused with
 * `{ error: 'Not found', message: 'Mapping not found' }`, and the MX check's
 * pace with a code alone, `{ error: 'mx_check_paced', retryAfterMs }`, which
 * gave nothing a person could read. Through the one writer, each refusal is a
 * code and a sentence: a migration this organisation does not have is
 * `migration_not_found`, and the pace says, in the words the page itself
 * says it in, to try again in a few seconds, with `retryAfterMs` beside it.
 *
 * The real routes over a real (in-process) ledger, both chains applied. The
 * migration's source mailbox has no address on record, so the MX check
 * answers `not_own_domain` and asks no resolver.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import type { LedgerDriver } from '@openmig/ledger';

// UUID family 0182c100-…, unused elsewhere in the repo.
const P = '0182c100-e29b-41d4-a716-4466554400';
const ORG = `${P}01`;
const OTHER = `${P}02`;
const CONN = `${P}21`;
const OTHERS_CONN = `${P}22`;
const BOX = `${P}31`;
const OTHERS_BOX = `${P}32`;
const MAPPING = `${P}11`;
const OTHERS_MAPPING = `${P}12`;

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: ORG, userId: 'owner', userRole: 'owner' });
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

/** A migration this organisation does not have, as every door here answers it. */
const NOT_ITS_OWN = { error: 'migration_not_found', message: 'Mapping not found' };

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  for (const [tenantId, conn, box, mappingId, n] of [
    [ORG, CONN, BOX, MAPPING, '1'],
    [OTHER, OTHERS_CONN, OTHERS_BOX, OTHERS_MAPPING, '2'],
  ] as const) {
    await sql('INSERT INTO tenant (id, name) VALUES ($1, $2)', [tenantId, `finish checks ${n}`]);
    await sql(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name) VALUES ($1, $2, 'source', 'imap', 'source')`,
      [conn, tenantId],
    );
    // No address on record: nothing of the person's to ask DNS about.
    await sql('INSERT INTO mailbox (id, tenant_id, connection_id) VALUES ($1, $2, $3)', [box, tenantId, conn]);
    await sql(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $3, 'active')`,
      [mappingId, tenantId, box],
    );
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

describe('a check the pace holds back', () => {
  it('is answered once, then refused for a few seconds, in a sentence and with the wait beside it', async () => {
    const first = await request(app).post(`/api/migrations/${MAPPING}/finish/mx-check`);
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    expect(first.body).toEqual({ domain: null, reason: 'not_own_domain' });

    const again = await request(app).post(`/api/migrations/${MAPPING}/finish/mx-check`);
    expect(again.status).toBe(429);
    expect(again.body).toEqual({
      error: 'mx_check_paced',
      message: 'Checked a moment ago; try again in a few seconds.',
      retryAfterMs: expect.any(Number),
    });
    expect(again.body.retryAfterMs).toBeGreaterThan(0);
    expect(Number(again.headers['retry-after'])).toBeGreaterThan(0);
  });
});

describe("another organisation's migration", () => {
  it.each([
    ['the addresses that receive its mail', 'get', 'finish/addresses'],
    ['its MX check', 'post', 'finish/mx-check'],
    ["its destination's space", 'get', 'destination-space'],
  ] as const)('is not found by %s, under the code a program matches', async (_what, method, path) => {
    const res = await request(app)[method](`/api/migrations/${OTHERS_MAPPING}/${path}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_ITS_OWN);
  });
});
