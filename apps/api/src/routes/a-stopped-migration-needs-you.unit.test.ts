// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION THAT STOPPED UNTIL ITS OWNER ACTS, AS THE API ANSWERS IT
 * (2026-12-23).
 *
 * `GET /api/attention` said that nothing was waiting for a migration whose
 * sign-in had ended: it counted queues, and nothing of it was in one. Here the
 * real route runs over a real in-process ledger, both chains, as `app_user`:
 * the rule is the ledger's own test's business
 * (`a-data-type-waiting-for-somebody.unit.test.ts`); this holds that the route
 * asks it, and that a migration which waits for that alone is on the list.
 *
 * And `GET /api/migrations/progress`, which the Migrations list draws each line
 * from, carried no cause, so a line could only say *Kept in step*. It says why
 * the last pass failed now, by its category.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';

// UUID family 0030b2c0-…, unused elsewhere in the repo.
const TENANT = '0030b2c0-e29b-41d4-a716-446655440001';
const CONN = '0030b2c0-e29b-41d4-a716-446655440011';
const BOX = '0030b2c0-e29b-41d4-a716-446655440021';
const STOPPED = '0030b2c0-e29b-41d4-a716-446655440031';
const FINE = '0030b2c0-e29b-41d4-a716-446655440032';

let driver: LedgerDriver;

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'pat', userRole: 'owner' });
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

async function sql(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
}

const lastPass = (mapping: string, domain: string, state: string, category: string | null) =>
  sql(
    `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, last_error, last_error_category, failed_side)
     VALUES ($1,$2,$3,$4,'the provider’s words',$5,'source')`,
    [TENANT, mapping, domain, state, category],
  );

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql(`INSERT INTO tenant (id, name) VALUES ($1,'fixture')`, [TENANT]);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','gmail','fixture','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','a@example.org')`,
    [BOX, TENANT, CONN],
  );
  for (const id of [STOPPED, FINE]) {
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name) VALUES ($1,$2,$3,'active',$4)`, [
      id,
      TENANT,
      BOX,
      id === STOPPED ? 'Gmail to Nextcloud' : 'Another one',
    ]);
    for (const domain of ['email', 'calendar']) {
      await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)`, [
        TENANT,
        id,
        domain,
      ]);
    }
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  await sql('DELETE FROM migration_status');
});

describe('GET /api/attention, for a migration that stopped', () => {
  it('lists it for that alone, naming its data types, and not the one that is fine', async () => {
    await lastPass(STOPPED, 'email', 'failed', 'auth_expired');
    await lastPass(STOPPED, 'calendar', 'failed', 'auth_expired');
    await lastPass(FINE, 'email', 'completed', null);

    const res = await request(app).get('/api/attention');

    expect(res.status).toBe(200);
    expect(res.body.mappings).toHaveLength(1);
    expect(res.body.mappings[0]).toMatchObject({
      mappingId: STOPPED,
      name: 'Gmail to Nextcloud',
      failing: ['email', 'calendar'],
      failuresWaiting: 0,
    });
    // The provider's words are the migration page's to show or to hold back, not this list's.
    expect(JSON.stringify(res.body)).not.toContain('the provider’s words');
  });

  it('lists nothing for one that failed on something that clears by itself', async () => {
    await lastPass(STOPPED, 'email', 'failed', 'network');
    expect((await request(app).get('/api/attention')).body.mappings).toEqual([]);
  });
});

describe('GET /api/migrations/progress, for a migration that stopped', () => {
  it('says why its last pass failed, by the category and never the words', async () => {
    await lastPass(STOPPED, 'email', 'failed', 'auth_expired');
    await lastPass(STOPPED, 'calendar', 'completed', null);

    const res = await request(app).get('/api/migrations/progress');

    expect(res.status).toBe(200);
    const mine: Array<{ domain: string; state: string; lastErrorCategory?: string }> = res.body.mappings.find(
      (m: { mappingId: string }) => m.mappingId === STOPPED,
    ).domains;
    expect(mine.find((d) => d.domain === 'email')).toMatchObject({ state: 'failed', lastErrorCategory: 'auth_expired' });
    expect(mine.find((d) => d.domain === 'calendar')).not.toHaveProperty('lastErrorCategory');
    expect(JSON.stringify(res.body)).not.toContain('the provider’s words');
  });
});
