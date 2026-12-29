// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PAGE THAT ASKS ONE THING AT A TIME (2026-12-24).
 *
 * Six reads of the API asked one transaction's connection several things with
 * `Promise.all`. `pg` warns about that and refuses it in its next major
 * version, which would have taken the list of migrations, a migration's own
 * page and the page of the person being migrated with it.
 *
 * `scripts/a-transaction-asked-several-things-at-once.unit.test.ts` reads the
 * source for the next one. This asks the served API, as `app_user` on a real
 * PostgreSQL, for each of the six pages, over a migration that has something in
 * every table they read, and counts how often a connection was asked while it
 * was still answering. None may be: not of these pages, and not on the way to
 * them. The count is shown to see one, on a connection of its own.
 *
 * Handed its database (`an-integration-test-is-handed-its-database`): it reads
 * `TEST_DATABASE_URL` and derives `app_user`'s URL from it.
 *
 * UUID family: 0138f700-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import pg from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { issueMappingLink, withTenant } from '@openmig/ledger';
import { issuePersonLink } from '@openmig/managed';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const JWT_SECRET = 'test-secret-for-integration-tests';
const asAppUser = Object.assign(new URL(PG), { username: 'app_user', password: 'app_password' }).toString();
vi.stubEnv('JWT_SECRET', JWT_SECRET);
vi.stubEnv('APP_DATABASE_URL', asAppUser);

const { default: app } = await import('../../index.ts');
const { seedMembership } = await import('../../__tests__/seed-membership.ts');

const P = '0138f700-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const MAPPING = `${P}31`;
const PERSON = `${P}41`;
const OWNER = 'owner-0138f700';

/** What a connection was asked while it was still answering something else. */
const askedOver: string[] = [];
const answering = new WeakMap<object, number>();
const query = pg.Client.prototype.query as (this: pg.Client, ...args: unknown[]) => unknown;
pg.Client.prototype.query = function (this: pg.Client, ...args: unknown[]): unknown {
  const open = answering.get(this) ?? 0;
  const [first] = args;
  if (open > 0) askedOver.push(typeof first === 'string' ? first : String((first as { text?: unknown }).text));
  answering.set(this, open + 1);
  const answered = (): void => void answering.set(this, (answering.get(this) ?? 1) - 1);
  const asked = query.apply(this, args);
  // A pool's own `query` has a callback and a connection of its own.
  if (asked instanceof Promise) asked.then(answered, answered);
  else answered();
  return asked;
} as typeof pg.Client.prototype.query;

const request = supertest(app);
const owner = {
  Authorization: `Bearer ${jwt.sign({ sub: OWNER, tenantId: TENANT, role: 'owner', email: 'owner@example.test' }, JWT_SECRET)}`,
};

let pool: pg.Pool;
let progressLinks: { ofTheMigration: string; ofThePerson: string };

beforeAll(async () => {
  pool = new pg.Pool({ connectionString: PG });
  await pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
  await pool.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'One thing at a time', 'active')`, [TENANT]);
  await seedMembership(pool, TENANT, OWNER);
  for (const [connection, box, role, kind] of [
    [`${P}11`, `${P}21`, 'source', 'imap'],
    [`${P}12`, `${P}22`, 'target', 'nextcloud'],
  ]) {
    await pool.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1, $2, $3, $4, $4, '{"host":"mail.example.test"}', 'connected')`,
      [connection, TENANT, role, kind],
    );
    await pool.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [box, TENANT, connection]);
  }
  await pool.query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, name, status)
     VALUES ($1, $2, $3, $4, 'Calendar and files', 'active')`,
    [MAPPING, TENANT, `${P}21`, `${P}22`],
  );
  await pool.query(
    `INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'calendar', true), ($1, $2, 'file', true)`,
    [TENANT, MAPPING],
  );
  await pool.query(
    `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, started_at, completed_at)
     VALUES ($1, $2, 'calendar', 'completed', now() - interval '2 minutes', now() - interval '1 minute')`,
    [TENANT, MAPPING],
  );
  await pool.query(
    `INSERT INTO migration_discovery (tenant_id, mapping_id, domain, collections, items, bytes) VALUES ($1, $2, 'calendar', 1, 3, 300)`,
    [TENANT, MAPPING],
  );
  await pool.query(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
     VALUES ($1, $2, 'calendar', 'Agenda', 'a@example.test', 'a', 'adopted')`,
    [TENANT, MAPPING],
  );
  await pool.query(
    `INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, stats) VALUES ($1, $2, 'incremental', 'schedule', 'succeeded', '{"itemsProcessed":2}')`,
    [TENANT, MAPPING],
  );
  await pool.query(`INSERT INTO verification_run (tenant_id, mapping_id, state) VALUES ($1, $2, 'running')`, [TENANT, MAPPING]);
  await pool.query(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, 'Mia')`, [PERSON, TENANT]);
  await pool.query(`INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1, $2, $3)`, [MAPPING, PERSON, TENANT]);

  const link = { tenantId: TENANT, purpose: 'view' as const, createdBy: OWNER, expiresAt: new Date(Date.now() + 86_400_000) };
  progressLinks = await withTenant(pool, TENANT, async (db) => ({
    ofTheMigration: (await issueMappingLink(db, { ...link, mappingId: MAPPING })).token,
    ofThePerson: (await issuePersonLink(db, { ...link, personId: PERSON })).token,
  }));
}, 120_000);

afterAll(async () => {
  await pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
  await pool.end();
  pg.Client.prototype.query = query as typeof pg.Client.prototype.query;
}, 60_000);

/** Each of the six reads, and one thing it says that only its last question knows. */
const PAGES: ReadonlyArray<readonly [page: string, path: () => string, says: Record<string, unknown>]> = [
  ['the list of migrations', () => '/api/migrations', { mappings: [{ id: MAPPING, domains: ['calendar', 'file'], sourceType: 'imap', targetType: 'nextcloud', lastSyncAt: expect.any(String) }] }],
  ['where each migration is', () => '/api/migrations/progress', { mappings: [{ mappingId: MAPPING, check: { state: 'running' } }] }],
  ["a migration's own page", () => `/api/migrations/${MAPPING}`, { id: MAPPING, sourceConnection: { kind: 'imap' }, targetConnection: { kind: 'nextcloud' } }],
  ['its runs', () => `/api/migrations/${MAPPING}/runs`, { runs: [{ itemsProcessed: 2 }], truncated: false }],
  ['what discovery found', () => `/api/migrations/${MAPPING}/discovery`, { discovered: true, domains: [{ domain: 'calendar', items: 3 }] }],
  ['the progress page of one migration', () => `/api/view/${progressLinks.ofTheMigration}`, { from: 'imap', started: true }],
  ["a person's progress page", () => `/api/view/${progressLinks.ofThePerson}`, { kind: 'person', migrations: [{ from: 'imap', to: 'nextcloud', started: true }] }],
];

describe('a page asks its transaction one thing at a time', () => {
  it.each(PAGES)('%s', async (_page, path, says) => {
    askedOver.length = 0;
    const answered = await request.get(path()).set(owner);
    expect(answered.status, answered.text).toBe(200);
    expect(answered.body).toMatchObject(says);
    expect(askedOver, 'asked of a connection that was still answering').toEqual([]);
  });

  /**
   * What a page needs before it may say *All 412 copied* (workplan 0189 T18,
   * small finding e): that nothing failed, and that the passes were over
   * everything and not over the last 90 days alone.
   */
  it('says what failed, and that only the last 90 days are copied, and neither where it is not so', async () => {
    const lines = async () =>
      ((await request.get('/api/migrations/progress').set(owner)).body as { mappings: { domains: Record<string, unknown>[] }[] }).mappings[0]!.domains[0]!;
    const links = async () => {
      const one = await request.get(`/api/view/${progressLinks.ofTheMigration}`);
      const all = await request.get(`/api/view/${progressLinks.ofThePerson}`);
      return [one.body, (all.body as { migrations: unknown[] }).migrations[0]] as Record<string, unknown>[];
    };
    expect(await lines()).not.toHaveProperty('itemsFailed');
    for (const said of await links()) expect(said).not.toHaveProperty('recentOnly');

    await pool.query(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
       VALUES ($1, $2, 'calendar', 'Agenda', 'b@example.test', 'b', 'failed')`,
      [TENANT, MAPPING],
    );
    const { rows } = await pool.query('SELECT source_config_override AS was FROM mailbox_mapping WHERE id = $1', [MAPPING]);
    await pool.query(
      `UPDATE mailbox_mapping SET source_config_override = coalesce(source_config_override, '{}'::jsonb) || $2::jsonb WHERE id = $1`,
      [MAPPING, JSON.stringify({ recentOnly: { days: 90, anchor: '2026-11-24T10:00:00.000Z' } })],
    );
    try {
      expect(await lines()).toMatchObject({ domain: 'calendar', itemsFailed: 1 });
      for (const said of await links()) expect(said.recentOnly).toBe(true);
    } finally {
      await pool.query(`DELETE FROM item WHERE mapping_id = $1 AND natural_key = 'b@example.test'`, [MAPPING]);
      await pool.query('UPDATE mailbox_mapping SET source_config_override = $2 WHERE id = $1', [MAPPING, (rows[0] as { was: unknown }).was]);
    }
  });

  it('and one that did not would be counted', async () => {
    askedOver.length = 0;
    const client = await pool.connect();
    try {
      await Promise.all([client.query('SELECT 1'), client.query('SELECT 2')]);
    } finally {
      client.release();
    }
    expect(askedOver).toEqual(['SELECT 2']);
  });
});
