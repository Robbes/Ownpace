// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// Integration tests for the 0013 discovery/confirm API routes: GET /api/scope-manifest,
// GET/POST /api/migrations/:id/discovery|discover|start, and the paused-sync guard. Runs against
// Testcontainers Postgres (pnpm test:integration). The happy-path /discover + /sync ENQUEUE is a
// thin string-id call to the job queue (pg-boss since alpha.18; covered by the unit tests); here we
// cover the paths that don't require a jobs database, which this file does not configure.
//
// UUID Family: e0d15000-e29b-41d4-a716-4466554400xx

process.env.JWT_SECRET = 'test-secret-for-integration-tests';
process.env.SECRET_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { SecretStore } from '@openmig/core/secret-store';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const appUserUrl = (u: string): string => {
  const url = new URL(u);
  url.username = 'app_user';
  url.password = 'app_password';
  return url.toString();
};
process.env.APP_DATABASE_URL = appUserUrl(PG);

import app from '../../index.ts';
import { seedMembership } from '../../__tests__/seed-membership.ts';

const TENANT = 'e0d15000-e29b-41d4-a716-446655440001';
const CONN = 'e0d15000-e29b-41d4-a716-446655440010';
const SRC_MB = 'e0d15000-e29b-41d4-a716-446655440020';
const TGT_MB = 'e0d15000-e29b-41d4-a716-446655440021';
const MAPPING = 'e0d15000-e29b-41d4-a716-446655440030'; // paused, used for discovery + guard + start
const NO_SUCH = 'e0d15000-e29b-41d4-a716-4466554400ff';

function token(tenantId: string): string {
  return jwt.sign(
    { sub: `user-${tenantId}`, tenantId, role: 'owner', email: `user@${tenantId}.test` },
    process.env.JWT_SECRET!,
  );
}

describe('discovery/confirm routes (0013 T4/T5)', () => {
  let pool: Pool;
  const request = supertest(app);

  beforeAll(async () => {
    pool = new Pool({ connectionString: PG });
    await pool.query(`INSERT INTO tenant (id, name, status, settings) VALUES ($1,'Disc T','active','{}') ON CONFLICT DO NOTHING`, [TENANT]);
    // Room for what this file starts: an agreed Large, the last plan (workplan 0109 T6; 0180).
    // It starts a migration of two kinds, past Free's one, and is not about the
    // tier's paths, which `a-start-past-the-tier.unit.test.ts` holds.
    await pool.query(
      `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by)
       VALUES ($1, 'tier', 'large', 6000, 0, 'room for the test')`,
      [TENANT],
    );
    // Membership gate (0020 T1): the minted tokens must belong to their tenants.
    await seedMembership(pool, TENANT, `user-${TENANT}`);
    // An IMAP source starts only with a stored password since workplan 0174 T1
    // (`awaitingGrant`), so the fixture stores one, as the create route does.
    const password = JSON.stringify(SecretStore.encryptCredentials({ username: 'src@example.invalid', password: 'fixture-not-a-password' }).encrypted);
    await pool.query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref) VALUES ($1,$2,'source','imap','src','{}','connected',$3) ON CONFLICT DO NOTHING`, [CONN, TENANT, password]);
    await pool.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, status) VALUES ($1,$3,$2,'user','active'),($4,$3,$2,'user','active') ON CONFLICT DO NOTHING`, [SRC_MB, CONN, TENANT, TGT_MB]);
    await pool.query(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status) VALUES ($1,$2,$3,$4,'mirror','paused') ON CONFLICT DO NOTHING`,
      [MAPPING, TENANT, SRC_MB, TGT_MB],
    );
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM tenant WHERE id = $1`, [TENANT]);
    await pool.end();
  });

  it('GET /api/scope-manifest returns the §11.2 manifest', async () => {
    const res = await request.get('/api/scope-manifest');
    expect(res.status).toBe(200);
    expect(res.body.version).toBeTruthy();
    expect(Array.isArray(res.body.migrates)).toBe(true);
    expect(Array.isArray(res.body.partial)).toBe(true);
    expect(Array.isArray(res.body.doesNotMigrate)).toBe(true);
    expect(res.body.doesNotMigrate.some((e: { item: string }) => /Teams/i.test(e.item))).toBe(true);
  });

  it('GET /:id/discovery is empty before any pass', async () => {
    const res = await request.get(`/api/migrations/${MAPPING}/discovery`).set('Authorization', `Bearer ${token(TENANT)}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ mappingId: MAPPING, discovered: false });
    expect(res.body.domains).toEqual([]);
  });

  it('POST /:id/sync is refused (409) while the mapping is paused', async () => {
    const res = await request.post(`/api/migrations/${MAPPING}/sync`).set('Authorization', `Bearer ${token(TENANT)}`).send({});
    expect(res.status).toBe(409);
  });

  it('GET /:id/discovery reflects stored counts', async () => {
    await pool.query(
      `INSERT INTO scope_selection (tenant_id, mapping_id, domain, included)
       VALUES ($1,$2,'email',true) ON CONFLICT (mapping_id, domain) DO UPDATE SET included = true`,
      [TENANT, MAPPING],
    );
    await pool.query(
      `INSERT INTO migration_discovery (tenant_id, mapping_id, domain, collections, items, bytes)
       VALUES ($1,$2,'email',2,10,1024) ON CONFLICT (tenant_id, mapping_id, domain) DO UPDATE SET items = EXCLUDED.items`,
      [TENANT, MAPPING],
    );
    const res = await request.get(`/api/migrations/${MAPPING}/discovery`).set('Authorization', `Bearer ${token(TENANT)}`);
    expect(res.status).toBe(200);
    expect(res.body.discovered).toBe(true);
    expect(res.body.domains).toHaveLength(1);
    expect(res.body.domains[0]).toMatchObject({ domain: 'email', collections: 2, items: 10, bytes: 1024 });
  });

  it('GET /:id/discovery drops a stored row for a domain the mapping does not carry', async () => {
    // The owner's fossil (2026-09-08): a pass from before #854 counted a
    // domain nobody had ticked and filed the FILE numbers under it. Nothing
    // deletes from migration_discovery, so the row outlived the fix and kept
    // being presented as part of what was about to be migrated.
    //
    // Its numbers are the Files row's, byte for byte, which is what made it
    // readable as a bug rather than as a count.
    await pool.query(
      `INSERT INTO scope_selection (tenant_id, mapping_id, domain, included)
       VALUES ($1,$2,'email',true), ($1,$2,'file',true)
       ON CONFLICT (mapping_id, domain) DO UPDATE SET included = true`,
      [TENANT, MAPPING],
    );
    await pool.query(
      `INSERT INTO migration_discovery (tenant_id, mapping_id, domain, collections, items, bytes)
       VALUES ($1,$2,'email',2,10,1024), ($1,$2,'file',6,180,899284070), ($1,$2,'task',6,180,899284070)
       ON CONFLICT (tenant_id, mapping_id, domain) DO UPDATE SET items = EXCLUDED.items`,
      [TENANT, MAPPING],
    );

    const res = await request.get(`/api/migrations/${MAPPING}/discovery`).set('Authorization', `Bearer ${token(TENANT)}`);
    expect(res.status).toBe(200);
    const domains: Array<{ domain: string }> = res.body.domains;
    expect(domains.map((d) => d.domain).sort()).toEqual(['email', 'file']);
    expect(domains.some((d) => d.domain === 'task')).toBe(false);

    // The row is FILTERED, not deleted: the evidence of what that pass saw is
    // still there for whoever has to explain it, and it comes back the moment
    // the selection says so.
    const stored = await pool.query(
      `SELECT domain FROM migration_discovery WHERE tenant_id = $1 AND mapping_id = $2 AND domain = 'task'`,
      [TENANT, MAPPING],
    );
    expect(stored.rowCount).toBe(1);
  });

  it('POST /:id/start activates the mapping (idempotent)', async () => {
    const res = await request.post(`/api/migrations/${MAPPING}/start`).set('Authorization', `Bearer ${token(TENANT)}`).send({});
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: MAPPING, status: 'active', activated: true });

    const row = await pool.query(`SELECT status FROM mailbox_mapping WHERE id = $1`, [MAPPING]);
    expect(row.rows[0].status).toBe('active');

    // Activation also enqueues the FIRST pass, so a quarter-hourly cadence is
    // how often the sync repeats rather than how long the first one waits.
    // There is no jobs database here (see the file header), so what this
    // proves is the shape that matters either way: the attempt is made, its
    // outcome rides back on the answer, and it does NOT cost the activation —
    // the mapping is active above, and the tick still picks it up.
    expect(res.body.firstRun).toBeDefined();
    if (res.body.firstRun.queued === false) {
      // A fault of ours, said with a reference: the setting the error names
      // is for the log, under that reference (workplan 0006 §Y).
      expect(res.body.firstRun.reason).toMatch(/fault on our side.*Reference [0-9a-f]{8}/);
      expect(res.body.firstRun.reason).not.toContain('JOBS_DATABASE_URL');
    } else {
      expect(typeof res.body.firstRun.runId).toBe('string');
    }

    // Idempotent second call — and NOT a second pass: `activated: false` says
    // nothing changed, so nothing is enqueued.
    const again = await request.post(`/api/migrations/${MAPPING}/start`).set('Authorization', `Bearer ${token(TENANT)}`).send({});
    expect(again.status).toBe(200);
    expect(again.body.activated).toBe(false);
    expect(again.body.firstRun).toBeUndefined();
  });

  it('404s for a mapping that does not exist', async () => {
    const auth = { Authorization: `Bearer ${token(TENANT)}` };
    expect((await request.get(`/api/migrations/${NO_SUCH}/discovery`).set(auth)).status).toBe(404);
    expect((await request.post(`/api/migrations/${NO_SUCH}/start`).set(auth).send({})).status).toBe(404);
    expect((await request.post(`/api/migrations/${NO_SUCH}/discover`).set(auth).send({})).status).toBe(404);
  });
});
