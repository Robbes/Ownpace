// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * FINISH, THE FINISH PAGE'S TWO CHECKS AND THE DESTINATION'S SPACE, REFUSED
 * IN THE ONE SHAPE (workplan 0182 T3, group 1).
 *
 * `finish-checks-routes.ts` and `destination-space-route.ts` refused with
 * `{ error: 'Not found', message: 'Mapping not found' }`, and the MX check's
 * pace with a code alone, `{ error: 'mx_check_paced', retryAfterMs }`, which
 * gave nothing a person could read. Through the one writer, each refusal is a
 * code and a sentence: a migration this organisation does not have is
 * `migration_not_found`, and the pace says, in the words the page itself
 * says it in, to try again in a few seconds, with `retryAfterMs` beside it.
 *
 * Finish itself says why in one message: the refusal's sentence, then what to
 * do instead. Two of the shared sentences (`finishTransition`) end in no full
 * stop, because the appliance still answers them as `error`; the door ends
 * them, so the two do not run into one.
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
import { MAX_ITEM_ATTEMPTS } from '@openmig/shared';
import { NO_SUCH_MIGRATION } from './not-found-by-id.ts';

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
/** Never started. */
const PAUSED = `${P}13`;
const PAUSED_BOX = `${P}33`;
/** Running, with two items that could not be migrated and await a decision. */
const FAILING = `${P}14`;
const FAILING_BOX = `${P}34`;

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
const NOT_ITS_OWN = NO_SUCH_MIGRATION;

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
  for (const [mappingId, box, status] of [
    [PAUSED, PAUSED_BOX, 'paused'],
    [FAILING, FAILING_BOX, 'active'],
  ] as const) {
    await sql('INSERT INTO mailbox (id, tenant_id, connection_id) VALUES ($1, $2, $3)', [box, ORG, CONN]);
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $3, $4)`, [
      mappingId,
      ORG,
      box,
      status,
    ]);
  }
  for (const key of ['failed-1', 'failed-2']) {
    await sql(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status,
                         attempt_count, last_error)
       VALUES ($1, $2, 'email', 'c', $3, $3, 'failed', $4, 'refused')`,
      [ORG, FAILING, key, MAX_ITEM_ATTEMPTS],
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

describe('Finish, refused', () => {
  it("ends the refusal's sentence before it says what to do instead: a migration never started", async () => {
    const res = await request(app).post(`/api/migrations/${PAUSED}/finish`).send({});
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'finish_refused',
      message:
        "Cannot finish a migration that is 'paused': it was paused, or never started. " +
        'Start it first — or remove the migration if it should not run at all.',
      code: 'paused',
    });
  });

  it('… and items that await a decision', async () => {
    const res = await request(app).post(`/api/migrations/${FAILING}/finish`).send({});
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'finish_refused',
      message:
        '2 item(s) could not be migrated and are awaiting a decision. ' +
        'Resolve them first — retry each item, or accept it to leave it behind; the failure queue lists every ' +
        'one. Finishing anyway leaves them unmigrated, knowingly.',
      code: 'unresolved_failures',
    });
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
