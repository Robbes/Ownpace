// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The four support routes, against a REAL database (workplan 0110 T4, plus
 * the retained-invoice screen).
 *
 * ## Why the route and not the view
 *
 * `support-views.unit.test.ts` already proves the views: an operator sees
 * rows, everybody else sees none, and every `support_` view carries the
 * predicate. All of that can be true while the ROUTE drops it on the floor —
 * a decision that is right and a caller that ignores it is the failure this
 * repo keeps rediscovering, most recently in 0108 T3, where the refusal was
 * computed correctly and the route wrote the row anyway.
 *
 * So this file asks the questions the view cannot answer:
 *
 *  - does the route read the VIEW, or did somebody point it at the table?
 *  - does a non-operator's request write a row into the log it is not in?
 *  - does a `404` — a read of nothing — get recorded as a read of somebody?
 *  - does anything the views deliberately omit come back out of a response?
 *  - does a time leave as the API description promises one, or as PostgreSQL
 *    wrote it?
 *
 * PGlite as `app_user`, both migration chains, and only `authenticateSubject`
 * stubbed: verifying a JWT is `auth.unit.test.ts`'s job, and everything that
 * matters here — row security, the views, the predicate, the log's grants —
 * is the product's own.
 *
 * UUID family 5f5c0000-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { pgliteDriver, runMigrations, withTenant } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations, tenantRef, currentTier } from '@openmig/managed';
import { BYTES_PER_GB, DISCOVERY_DOMAINS, FAILURE_CATEGORIES } from '@openmig/shared';
import type { TenantId } from '@openmig/shared';

const TENANT_A = '5f5c0000-e29b-41d4-a716-446655442201';
const TENANT_B = '5f5c0000-e29b-41d4-a716-446655442202';
const CONN_A = '5f5c0000-e29b-41d4-a716-446655442211';
const BOX_A = '5f5c0000-e29b-41d4-a716-446655442221';
const MAPPING_A = '5f5c0000-e29b-41d4-a716-446655442231';
/** Alpha's second migration, seeded for the tier only: more paths than one migration carries. */
const MAPPING_A2 = '5f5c0000-e29b-41d4-a716-446655442232';
/** Alpha's third and fourth, seeded for the tier only: Free runs twelve since 2026-12-06. */
const MAPPING_A3 = '5f5c0000-e29b-41d4-a716-446655442233';
const MAPPING_A4 = '5f5c0000-e29b-41d4-a716-446655442234';
/**
 * A tenant that has been ERASED: hashed into `erasure_record.tenant_ref` and
 * deliberately never inserted into `tenant`, because that is the state under
 * test. Its invoice survives, detached.
 */
const ERASED_TENANT = '5f5c0000-e29b-41d4-a716-446655442203';
/** A tenant CLOSED but not yet purged — its erasure record retains nothing. */
const CLOSING_TENANT = '5f5c0000-e29b-41d4-a716-446655442204';
const RETAINED_INVOICE = '5f5c0000-e29b-41d4-a716-446655442241';
/** What the detached invoice says about who it was for, stamped at purge. */
const BILLED_TO = 'Gamma BV';
/** A well-formed id that is not in the database — the "no such thing" case. */
const ABSENT = '5f5c0000-e29b-41d4-a716-446655442299';

const OPERATOR = 'operator-subject-0110';
const NOT_OPERATOR = 'ordinary-subject-0110';

/** The credential text the views must never let out. */
const SECRET_REF = 'encrypted-blob-that-must-never-be-served';
/** Prose with an address in it — exactly what `last_error` holds. */
const ERROR_PROSE = 'IMAP LOGIN failed for someone@example.invalid in folder Salaris 2025';
/** In `tenant.settings`, which the view does not select and a table read would. */
const TENANT_NOTE = 'internal-tenant-note-that-must-never-be-served';
/** A decision's `summary` — prose about one mailbox, counted and never served. */
const DECISION_PROSE = 'quota exceeded for finance@example.invalid';

let driver: LedgerDriver;
/** Set per test — the subject `authenticateSubject` pretends to have verified. */
let caller: string | undefined;

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  return {
    ...actual,
    authenticateSubject: (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (caller === undefined) return void res.status(401).json({ error: 'Unauthorized' });
      Object.assign(req, { userId: caller });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: supportRoutes } = await import('./support.ts');

const app = express();
app.use(express.json());
app.use('/api/support', supportRoutes);

/** Read a table directly, as the owner, to see what really exists. */
async function rows(sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    const r = await conn.query(sql, params);
    return r.rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

const logRows = () =>
  rows('SELECT operator_user_id, tenant_id, view_name FROM support_read ORDER BY at, view_name');

/** The same log, with the two facts a SEARCH records and nothing else does (0019). */
const searchLogRows = () =>
  rows(
    'SELECT view_name, tenant_id, query, result_count FROM support_read ORDER BY at, view_name',
  );

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });

  const conn = await driver.acquire();
  try {
    const q = (sql: string, p: unknown[] = []) => conn.query(sql, p);
    await q('INSERT INTO tenant (id, name, settings) VALUES ($1,$2,$3::jsonb)', [
      TENANT_A,
      'Alpha BV',
      JSON.stringify({ notes: TENANT_NOTE }),
    ]);
    await q('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT_B, 'Beta BV']);
    await q(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, joined_at)
       VALUES ($1,'sub-jan','jan@alpha.test','owner','active',now()),
              ($2,'sub-ana','ana@beta.test','admin','active',now()),
              ($1,'sub-gone','gone@alpha.test','admin','removed',now())`,
      [TENANT_A, TENANT_B],
    );
    await q(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
       VALUES ($1,$2,'source','imap','Alpha mail','{"host":"mail.internal.example"}'::jsonb,'connected',$3)`,
      [CONN_A, TENANT_A, SECRET_REF],
    );
    await q(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
       VALUES ($1,$2,$3,'user','someone@example.invalid')`,
      [BOX_A, TENANT_A, CONN_A],
    );
    await q(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name)
       VALUES ($1,$2,$3,'active','Alpha migration')`,
      [MAPPING_A, TENANT_A, BOX_A],
    );
    await q(
      `INSERT INTO migration_status
         (id, tenant_id, mapping_id, domain, state, last_error, last_error_category, failed_side)
       VALUES (gen_random_uuid(), $1, $2, 'email', 'failed', $3, 'auth_expired', 'source')`,
      [TENANT_A, MAPPING_A, ERROR_PROSE],
    );
    await q(
      `INSERT INTO invoice (id, tenant_id, period_start, period_end, status, total, currency)
       VALUES (gen_random_uuid(), $1, DATE '2026-07-01', DATE '2026-07-31', 'sent', 42.50, 'EUR')`,
      [TENANT_A],
    );
    // One pending decision on the mapping, one on the tenant alone
    // (workplan 0110 T5). The second carries the address the count exists to
    // avoid serving.
    await q(
      `INSERT INTO decision (id, tenant_id, mapping_id, category, summary, subject_key, status)
       VALUES (gen_random_uuid(), $1, $2, 'quota', $3, 'k1', 'pending')`,
      [TENANT_A, MAPPING_A, DECISION_PROSE],
    );
    await q(
      `INSERT INTO decision (id, tenant_id, mapping_id, category, summary, subject_key, status)
       VALUES (gen_random_uuid(), $1, NULL, 'new_mailbox', 'a mailbox nobody has placed', 'k2', 'pending')`,
      [TENANT_A],
    );
    // An ERASED tenant, in the state `purgeTenant` actually leaves behind: the
    // tenant row gone, its invoice detached (`tenant_id` NULL) and stamped
    // with the name it was billed to, and an `erasure_record` naming the
    // invoice by id under a HASH of the tenant id. Seeded as the end state
    // rather than by calling `purgeTenant`, so this file keeps testing the
    // routes; `offboarding.unit.test.ts` is what proves the purge produces it.
    await q(
      `INSERT INTO invoice
         (id, tenant_id, billed_to_name, period_start, period_end, status, total, currency)
       VALUES ($1, NULL, $2, DATE '2026-05-01', DATE '2026-05-31', 'paid', 99.00, 'EUR')`,
      [RETAINED_INVOICE, BILLED_TO],
    );
    await q(
      `INSERT INTO erasure_record
         (tenant_ref, requested_at, window_days, purged_at, retained_invoice_ids, invoice_numbers)
       VALUES ($1, TIMESTAMPTZ '2026-06-01T00:00:00Z', 30,
               TIMESTAMPTZ '2026-07-01T00:00:00Z', ARRAY[$2::uuid], ARRAY['2026-0007', '2026-0010'])`,
      [tenantRef(ERASED_TENANT), RETAINED_INVOICE],
    );
    // Closed but NOT yet purged: the record exists, the array is empty. Its
    // tenant would still be live and its invoices still on its own page, which
    // is why this must contribute nothing here.
    await q(
      `INSERT INTO erasure_record (tenant_ref, requested_at, window_days)
       VALUES ($1, TIMESTAMPTZ '2026-08-01T00:00:00Z', 7)`,
      [tenantRef(CLOSING_TENANT)],
    );
    await q(
      `INSERT INTO platform_operator (user_id, email, note)
       VALUES ($1, 'operator@ownpace.eu', 'workplan 0110 T4 fixture')`,
      [OPERATOR],
    );
  } finally {
    await conn.release();
  }
},
  // 120s, not vitest's default 10s for hooks. This builds BOTH migration chains
  // in an in-memory Postgres before a single test runs, which is most of a
  // second per migration and grew past the default when the managed chain
  // reached eleven. It passed alone and failed only in a full `--project unit`
  // run, where the machine is doing dozens of other files at once — the worst
  // way to find out, and the reason the number is stated here rather than left
  // to luck. The root config's own note records the same class of trap: inline
  // `projects` entries do not inherit root timeouts.
  // It had 30s until 2026-12-18. On 2026-12-08 a sibling's 30s ran out on a
  // slow runner, with no test failing, so this has the 120s its siblings get
  // (#2371).
  120_000,
);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  caller = undefined;
  await rows('DELETE FROM support_read');
});

/** The bearer value is never inspected — `authenticateSubject` is stubbed. */
const get = (path: string) => request(app).get(path).set('Authorization', 'Bearer stub');

describe('an operator is served, and the serving is recorded', () => {
  it('lists every organisation', async () => {
    caller = OPERATOR;
    const res = await get('/api/support/tenants');
    expect(res.status).toBe(200);
    const names = (res.body.tenants as Array<{ tenant_name: string }>).map((t) => t.tenant_name);
    expect(names).toEqual(['Alpha BV', 'Beta BV']);
  });

  it('records the list as ONE read, with no organisation named', async () => {
    caller = OPERATOR;
    await get('/api/support/tenants');
    expect(await logRows()).toEqual([
      { operator_user_id: OPERATOR, tenant_id: null, view_name: 'tenants' },
    ]);
  });

  it('serves one organisation with its connections, migrations and invoices', async () => {
    caller = OPERATOR;
    const res = await get(`/api/support/tenants/${TENANT_A}`);
    expect(res.status).toBe(200);
    expect(res.body.tenant.tenant_name).toBe('Alpha BV');
    expect(res.body.connections).toHaveLength(1);
    expect(res.body.connections[0].display_name).toBe('Alpha mail');
    expect(res.body.migrations).toHaveLength(1);
    expect(res.body.migrations[0].name).toBe('Alpha migration');
    expect(res.body.invoices).toHaveLength(1);
    expect(res.body.invoices[0].status).toBe('sent');
    // What the customer quotes from their own page, and whether it is a
    // credit note (managed 0058). This one predates the books, so it has none.
    expect(res.body.invoices[0]).toMatchObject({ invoice_number: null, kind: 'invoice' });
  });

  it('records that organisation, named', async () => {
    caller = OPERATOR;
    await get(`/api/support/tenants/${TENANT_A}`);
    expect(await logRows()).toEqual([
      { operator_user_id: OPERATOR, tenant_id: TENANT_A, view_name: 'tenant' },
    ]);
  });

  it('serves one migration, per domain, with the category and not the prose', async () => {
    caller = OPERATOR;
    const res = await get(`/api/support/migrations/${MAPPING_A}`);
    expect(res.status).toBe(200);
    expect(res.body.migration.name).toBe('Alpha migration');
    expect(res.body.domains).toHaveLength(1);
    expect(res.body.domains[0].state).toBe('failed');
    expect(res.body.domains[0].last_error_category).toBe('auth_expired');
    // The side the pass named (0094 T5), through the view's own column list.
    expect(res.body.domains[0].failed_side).toBe('source');
    expect(res.body.domains[0]).not.toHaveProperty('last_error');
  });

  it('records the migration against its OWN organisation, not one the caller named', async () => {
    caller = OPERATOR;
    await get(`/api/support/migrations/${MAPPING_A}`);
    expect(await logRows()).toEqual([
      { operator_user_id: OPERATOR, tenant_id: TENANT_A, view_name: 'migration' },
    ]);
  });
});

describe('a signed-in non-operator gets nothing and leaves nothing', () => {
  it('gets an empty list rather than a 403 — the database decided, not the route', async () => {
    caller = NOT_OPERATOR;
    const res = await get('/api/support/tenants');
    expect(res.status).toBe(200);
    expect(res.body.tenants).toEqual([]);
  });

  it('writes NO row into the log', async () => {
    // The hole found while building this: the middleware in front of these
    // routes asks only for a valid token, and the views correctly return
    // nothing — so without the helper's own `WHERE EXISTS`, any signed-in
    // person could pollute the one record standing in for the consent the
    // owner dropped, by exactly the people it is not about.
    caller = NOT_OPERATOR;
    await get('/api/support/tenants');
    await get(`/api/support/tenants/${TENANT_A}`);
    await get(`/api/support/migrations/${MAPPING_A}`);
    expect(await logRows()).toEqual([]);
  });

  it('cannot tell a real organisation from an absent one', async () => {
    caller = NOT_OPERATOR;
    const real = await get(`/api/support/tenants/${TENANT_A}`);
    const absent = await get(`/api/support/tenants/${ABSENT}`);
    expect(real.status).toBe(404);
    expect(absent.status).toBe(404);
    expect(real.body).toEqual(absent.body);
    // In the one shape (workplan 0182 T3): a code, and the sentence it said.
    expect(absent.body).toEqual({ error: 'organisation_not_found', message: 'No such organisation' });
  });

  it('cannot tell a real migration from an absent one', async () => {
    caller = NOT_OPERATOR;
    const real = await get(`/api/support/migrations/${MAPPING_A}`);
    const absent = await get(`/api/support/migrations/${ABSENT}`);
    expect(real.status).toBe(404);
    expect(absent.status).toBe(404);
    expect(real.body).toEqual(absent.body);
    expect(absent.body).toEqual({ error: 'migration_not_found', message: 'No such migration' });
  });
});

describe('a read of nothing is not recorded as a read of somebody', () => {
  it('logs nothing when an operator asks for an organisation that is not there', async () => {
    caller = OPERATOR;
    const res = await get(`/api/support/tenants/${ABSENT}`);
    expect(res.status).toBe(404);
    expect(await logRows()).toEqual([]);
  });

  it('logs nothing when an operator asks for a migration that is not there', async () => {
    caller = OPERATOR;
    const res = await get(`/api/support/migrations/${ABSENT}`);
    expect(res.status).toBe(404);
    expect(await logRows()).toEqual([]);
  });

  it('still logs the LIST when it comes back empty for an operator', async () => {
    // An empty list plus a log row is an operator on a platform with no
    // customers; an empty list and no row is somebody who was never an
    // operator. Skipping the call on zero rows would erase the difference,
    // which is the one thing this log exists to keep.
    caller = OPERATOR;
    // `WHERE tenant_id IS NOT NULL`, because what this empties is the platform
    // of CUSTOMERS. A detached invoice belongs to no tenant — it is what an
    // erasure deliberately left behind — so deleting it here would be
    // incidental rather than intended, and would silently break the retained
    // invoice fixture below while the restore block put back only what it
    // meant to remove.
    await rows('DELETE FROM invoice WHERE tenant_id IS NOT NULL');
    await rows('DELETE FROM decision');
    await rows('DELETE FROM migration_status');
    await rows('DELETE FROM mailbox_mapping');
    await rows('DELETE FROM mailbox');
    await rows('DELETE FROM connection');
    const before = await rows('SELECT id, name, status, settings FROM tenant ORDER BY name');
    await rows('DELETE FROM tenant');
    try {
      const res = await get('/api/support/tenants');
      expect(res.status).toBe(200);
      expect(res.body.tenants).toEqual([]);
      expect(await logRows()).toEqual([
        { operator_user_id: OPERATOR, tenant_id: null, view_name: 'tenants' },
      ]);
    } finally {
      // Restored rather than left deleted: the fixtures are shared, and a test
      // that empties the database for the ones after it is a flake with a
      // schedule.
      for (const t of before) {
        await rows('INSERT INTO tenant (id, name, status, settings) VALUES ($1,$2,$3,$4)', [
          t.id,
          t.name,
          t.status,
          t.settings,
        ]);
      }
      await rows(
        `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
         VALUES ($1,$2,'source','imap','Alpha mail','{"host":"mail.internal.example"}'::jsonb,'connected',$3)`,
        [CONN_A, TENANT_A, SECRET_REF],
      );
      await rows(
        `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
         VALUES ($1,$2,$3,'user','someone@example.invalid')`,
        [BOX_A, TENANT_A, CONN_A],
      );
      await rows(
        `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name)
         VALUES ($1,$2,$3,'active','Alpha migration')`,
        [MAPPING_A, TENANT_A, BOX_A],
      );
      await rows(
        `INSERT INTO migration_status
           (id, tenant_id, mapping_id, domain, state, last_error, last_error_category)
         VALUES (gen_random_uuid(), $1, $2, 'email', 'failed', $3, 'auth_expired')`,
        [TENANT_A, MAPPING_A, ERROR_PROSE],
      );
      await rows(
        `INSERT INTO invoice (id, tenant_id, period_start, period_end, status, total, currency)
         VALUES (gen_random_uuid(), $1, DATE '2026-07-01', DATE '2026-07-31', 'sent', 42.50, 'EUR')`,
        [TENANT_A],
      );
      await rows(
        `INSERT INTO decision (id, tenant_id, mapping_id, category, summary, subject_key, status)
         VALUES (gen_random_uuid(), $1, $2, 'quota', $3, 'k1', 'pending')`,
        [TENANT_A, MAPPING_A, DECISION_PROSE],
      );
      await rows(
        `INSERT INTO decision (id, tenant_id, mapping_id, category, summary, subject_key, status)
         VALUES (gen_random_uuid(), $1, NULL, 'new_mailbox', 'a mailbox nobody has placed', 'k2', 'pending')`,
        [TENANT_A],
      );
    }
  });
});

describe('what the response body may never contain', () => {
  it('serves no credential, no config and no error prose, at any level', async () => {
    caller = OPERATOR;
    const bodies = [
      (await get('/api/support/tenants')).text,
      (await get(`/api/support/tenants/${TENANT_A}`)).text,
      (await get(`/api/support/migrations/${MAPPING_A}`)).text,
    ].join('\n');

    // The fixtures put each of these behind the boundary on purpose, so a
    // route that selected from the TABLE instead of the view would fail here
    // rather than pass on a body nobody read.
    expect(bodies).not.toContain(SECRET_REF);
    expect(bodies).not.toContain('mail.internal.example');
    expect(bodies).not.toContain('Salaris 2025');
    expect(bodies).not.toContain('someone@example.invalid');
    expect(bodies).not.toContain(TENANT_NOTE);
    expect(bodies).not.toContain(DECISION_PROSE);
    // ...and the check is not vacuous: what SHOULD be there, is.
    expect(bodies).toContain('Alpha migration');
    expect(bodies).toContain('auth_expired');
  });
});

describe('the ways in that are refused before any database is touched', () => {
  it('answers 401 with no subject on the request', async () => {
    caller = undefined;
    expect((await get('/api/support/tenants')).status).toBe(401);
  });

  it("answers its own 401 as not_signed_in, where sign-in let a request through with no subject", async () => {
    // An empty subject passes the stand-in above, so the 401 met here is each
    // route's own, in the one shape (workplan 0182 T3).
    caller = '';
    for (const res of [
      await get('/api/support/tenants'),
      await get(`/api/support/tenants/${TENANT_A}`),
      await get(`/api/support/migrations/${MAPPING_A}`),
      await get('/api/support/people?q=jan'),
      await get('/api/support/retained-invoices'),
      await get('/api/support/money-to-give-back'),
      await get('/api/support/log'),
      await get('/api/support/audit-export'),
    ]) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: 'not_signed_in', message: 'No subject on this request' });
    }
    expect(await logRows()).toEqual([]);
  });

  it('answers 400, not 500, for an id that is not a uuid', async () => {
    caller = OPERATOR;
    const tenant = await get('/api/support/tenants/not-a-uuid');
    const migration = await get('/api/support/migrations/00000000-oops');
    expect(tenant.status).toBe(400);
    expect(migration.status).toBe(400);
    expect(tenant.body).toEqual({ error: 'invalid_path', message: 'tenantId must be one uuid' });
    expect(migration.body).toEqual({ error: 'invalid_path', message: 'mappingId must be one uuid' });
    expect(await logRows()).toEqual([]);
  });
});

describe('the spec describes what these routes actually serve', () => {
  it('documents every failure category the column can hold, and only those', () => {
    // The enum in `openapi.yaml` is a copy, and a copy rots. Asserted against
    // the source so that adding a category — or renaming one — fails here
    // rather than in a client generated from a spec that is wrong.
    //
    // IT DID EXACTLY THAT, twice: `source_refused` and `format_refused` landed
    // on 2026-09-17 and the spec followed. What did NOT follow was this test's
    // own name, which stated a total and predicted that the next one added
    // would fail here. It did. The name no longer counts anything, and
    // `a-count-in-a-sentence-the-table-outgrew.unit.test.ts` holds the rest.
    const spec = parseYaml(
      readFileSync(join(import.meta.dirname, '../../docs/openapi.yaml'), 'utf-8'),
    ) as {
      components: {
        schemas: {
          SupportMigrationDomain: { properties: { last_error_category: { enum: string[] } } };
        };
      };
    };
    const documented =
      spec.components.schemas.SupportMigrationDomain.properties.last_error_category.enum;
    expect([...documented].sort()).toEqual([...FAILURE_CATEGORIES].sort());
  });
});


describe('what is waiting on the customer, counted (workplan 0110 T5)', () => {
  it('serves the two counts, and they deliberately do not agree', async () => {
    // `decision.mapping_id` is nullable by design, so an organisation can be
    // waiting on something no migration owns. Two counts that added up would
    // mean one of them was wrong.
    caller = OPERATOR;
    const list = await get('/api/support/tenants');
    const alpha = (list.body.tenants as Array<Record<string, unknown>>).find(
      (t) => t.tenant_id === TENANT_A,
    );
    expect(Number(alpha?.pending_decision_count)).toBe(2);

    const one = await get(`/api/support/tenants/${TENANT_A}`);
    expect(Number(one.body.tenant.pending_decision_count)).toBe(2);
    expect(Number(one.body.migrations[0].pending_decision_count)).toBe(1);

    const migration = await get(`/api/support/migrations/${MAPPING_A}`);
    expect(Number(migration.body.migration.pending_decision_count)).toBe(1);
  });

  it('serves the count and never the decision', async () => {
    // The one thing a count must not become. `summary` is prose a detector
    // wrote about a specific mailbox; the view does not select it, so a route
    // that reached for the table instead would fail here.
    caller = OPERATOR;
    const bodies = [
      (await get('/api/support/tenants')).text,
      (await get(`/api/support/tenants/${TENANT_A}`)).text,
      (await get(`/api/support/migrations/${MAPPING_A}`)).text,
    ].join('\n');
    expect(bodies).not.toContain(DECISION_PROSE);
    expect(bodies).not.toContain('finance@example.invalid');
    expect(bodies).not.toContain('a mailbox nobody has placed');
  });
});



describe('the invoices an erasure kept', () => {
  it('serves a detached invoice that no tenant page could reach', async () => {
    // The whole point. This invoice has `tenant_id` NULL and the organisation
    // it billed no longer exists, so every other route on this surface —
    // each of which filters `WHERE tenant_id = $1` — is structurally unable to
    // return it. Before this route the rows kept for tax retention were kept
    // and unreadable.
    caller = OPERATOR;
    const res = await get('/api/support/retained-invoices');
    expect(res.status).toBe(200);
    expect(res.body.invoices).toHaveLength(1);
    const [only] = res.body.invoices as Array<Record<string, unknown>>;
    expect(only?.invoice_id).toBe(RETAINED_INVOICE);
    expect(only?.billed_to_name).toBe(BILLED_TO);
    expect(only?.status).toBe('paid');
  });

  it('identifies the erasure by hash, and carries no tenant id at all', async () => {
    // `erasure_record` holds a sha256 precisely so it cannot be read back into
    // a list of former customers. A response that leaked the id — or that a
    // later change made "helpful" by joining one in — would undo that, so the
    // assertion is against the whole body rather than one field.
    caller = OPERATOR;
    const res = await get('/api/support/retained-invoices');
    expect(res.body.invoices[0].tenant_ref).toBe(tenantRef(ERASED_TENANT));
    expect(res.text).not.toContain(ERASED_TENANT);
  });

  it('serves the numbers of the copies an erasure deleted, by its hash, to look up in the books (0111 T10)', async () => {
    caller = OPERATOR;
    const res = await get('/api/support/retained-invoices');
    // Only the purged erasure: the one closed and not yet purged has none.
    expect(res.body.numbers).toEqual([
      {
        tenant_ref: tenantRef(ERASED_TENANT),
        erasure_requested_at: expect.anything(),
        purged_at: expect.anything(),
        invoice_numbers: ['2026-0007', '2026-0010'],
      },
    ]);
  });

  it('records the read with no organisation named', async () => {
    caller = OPERATOR;
    await get('/api/support/retained-invoices');
    expect(await logRows()).toEqual([
      { operator_user_id: OPERATOR, tenant_id: null, view_name: 'retained_invoices' },
    ]);
  });

  it('tells a non-operator nothing, and writes nothing about them', async () => {
    caller = NOT_OPERATOR;
    const res = await get('/api/support/retained-invoices');
    expect(res.status).toBe(200);
    expect(res.body.invoices).toEqual([]);
    expect(res.body.numbers).toEqual([]);
    expect(await logRows()).toEqual([]);
  });

  it('refuses a request with no subject', async () => {
    caller = undefined;
    expect((await get('/api/support/retained-invoices')).status).toBe(401);
    expect(await logRows()).toEqual([]);
  });

  it('does not double-count with the live tenant surface, in either direction', async () => {
    // The two surfaces partition the invoices rather than overlapping, and it
    // falls out of WHEN `retained_invoice_ids` is written — at purge, after
    // the detach — rather than out of a predicate somebody has to remember.
    // A closed-but-unpurged tenant is seeded with an empty array for exactly
    // this: it must contribute nothing here while its invoices are still on
    // its own page.
    caller = OPERATOR;
    const retained = (await get('/api/support/retained-invoices')).body.invoices as Array<
      Record<string, unknown>
    >;
    const live = (await get(`/api/support/tenants/${TENANT_A}`)).body.invoices as Array<
      Record<string, unknown>
    >;

    expect(retained.map((i) => i.invoice_id)).toEqual([RETAINED_INVOICE]);
    expect(live.map((i) => i.invoice_id)).not.toContain(RETAINED_INVOICE);
    const liveIds = new Set(live.map((i) => i.invoice_id));
    expect(retained.some((i) => liveIds.has(i.invoice_id))).toBe(false);
  });
});

describe('the tier the month has earned so far (0109 T4, surfaced)', () => {
  // Seeded HERE rather than in the file's beforeAll: the empty-list test above
  // deletes and restores the tenants, and rows seeded before it would need to
  // be part of its restore block — a coupling this data has no reason to buy.
  //
  // The numbers are chosen so the derivation FLIPS if any input is dropped:
  //  - recorded peak 1, live slot-holders 15 (14 active + 1 paused, over four
  //    migrations; the cutover row holds nothing) → the paths axis says Small
  //    only because the LIVE number is folded in (Free runs 12, Small 24, since
  //    2026-12-06); from the recorded peak alone it says Free.
  //  - meter 100 GB → the data axis says Free, so `decided_by` is 'paths' —
  //    and the meter still shows in the evidence, so dropping it is visible.
  beforeAll(async () => {
    const conn = await driver.acquire();
    try {
      const q = (sql: string, p: unknown[] = []) => conn.query(sql, p);
      await q(
        `INSERT INTO occupancy_peak (tenant_id, month, peak_paths, peak_at)
         VALUES ($1, date_trunc('month', now())::date, 1, TIMESTAMPTZ '2026-08-12T10:00:00Z')`,
        [TENANT_A],
      );
      await q('INSERT INTO bytes_moved (tenant_id, bytes) VALUES ($1, $2)', [TENANT_A, 100 * BYTES_PER_GB]);
      // Four data types the migration carries, one of them stopped in the
      // lane (0128 T4, D2 (c)), and one it no longer carries.
      for (const [domain, state, included, stopped] of [
        ['email', 'active', true, false],
        ['calendar', 'active', true, false],
        ['contact', 'paused', true, false],
        ['task', 'continuous', true, true],
        ['file', 'active', false, false],
      ] as const) {
        await q(
          `INSERT INTO scope_selection (tenant_id, mapping_id, domain, included)
           VALUES ($1, $2, $3, $4)`,
          [TENANT_A, MAPPING_A, domain, included],
        );
        await q(
          `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, stopped_at)
           VALUES ($1, $2, $3, $4, ${stopped ? 'now()' : 'NULL'})`,
          [TENANT_A, MAPPING_A, domain, state],
        );
      }
      // Three more migrations, four data types running in each: one migration
      // carries five at most, and the paths axis passes Free's 12 only at 13.
      for (const mapping of [MAPPING_A2, MAPPING_A3, MAPPING_A4]) {
        await q(
          `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status)
           VALUES ($1,$2,$3,'active')`,
          [mapping, TENANT_A, BOX_A],
        );
        for (const domain of DISCOVERY_DOMAINS.filter((d) => d !== 'task')) {
          await q(
            `INSERT INTO scope_selection (tenant_id, mapping_id, domain, included)
             VALUES ($1, $2, $3, true)`,
            [TENANT_A, mapping, domain],
          );
          await q(
            `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state)
             VALUES ($1, $2, $3, 'active')`,
            [TENANT_A, mapping, domain],
          );
        }
      }
      // A second organisation where only the DATA axis says anything: 800 GB
      // moved, nothing running, nothing recorded.
      await q('INSERT INTO bytes_moved (tenant_id, bytes) VALUES ($1, $2)', [TENANT_B, 800 * BYTES_PER_GB]);
    } finally {
      await conn.release();
    }
  });

  it('serves the derivation with its evidence, live occupancy folded in', async () => {
    caller = OPERATOR;
    const res = await get(`/api/support/tenants/${TENANT_A}`);
    expect(res.status).toBe(200);
    const usage = res.body.usage as Record<string, unknown>;
    // Small, and by PATHS: 15 slot-holders clear the 12 Free runs while
    // 100 GB does not clear Free's 150. From the recorded peak alone this
    // would read Free/'both' — a route that ignores the live counts fails here.
    expect((usage.tier as Record<string, unknown>).id).toBe('small');
    expect(usage.decided_by).toBe('paths');
    expect(usage.evidence).toEqual({ peak_paths: 15, gb_moved: 100 });
    // The observations behind it, separately: the mark somebody recorded and
    // when, and what stands right now. The path stopped in the lane is
    // counted under its state and stop and NOT as a slot-holder — a route that
    // counted rows instead of asking `holdsASlot` would say 16 here. The data
    // type the migration no longer carries is not a path at all.
    expect(usage.recorded_peak_paths).toBe(1);
    expect(new Date(usage.recorded_peak_at as string).toISOString()).toBe(
      '2026-08-12T10:00:00.000Z',
    );
    expect(usage.paths_now).toBe(15);
    expect(usage.paths_by_state).toEqual({ active: 14, paused: 1, 'continuous (stopped)': 1 });
  });

  it('agrees with the calculator the invoice will use — before AND after its true-up', async () => {
    // The parity that makes this screen trustworthy: `currentTier` is what T5
    // will bill from, and it WRITES the month up before reading. The screen
    // must reach the same answer without writing anything — and must still
    // agree after the calculator's true-up has moved the recorded mark.
    caller = OPERATOR;
    const before = (await get(`/api/support/tenants/${TENANT_A}`)).body.usage as Record<
      string,
      { peak_paths?: number; gb_moved?: number; id?: string }
    >;

    const billed = await withTenant(driver, TENANT_A, async (db) =>
      currentTier(db, TENANT_A as TenantId),
    );
    expect(billed.tier?.id).toBe(before.tier?.id);
    expect(billed.decidedBy).toBe(before.decided_by as unknown as string);
    expect(billed.evidence.peakPaths).toBe(before.evidence?.peak_paths);
    expect(billed.evidence.gbMoved).toBe(before.evidence?.gb_moved);

    // The calculator's true-up just raised the recorded mark to 15. The screen
    // reads the same tables, so it now shows the raised mark — and the SAME
    // tier, because folding the live count in is exactly what the true-up
    // writes down.
    const after = (await get(`/api/support/tenants/${TENANT_A}`)).body.usage as Record<
      string,
      unknown
    >;
    expect(after.recorded_peak_paths).toBe(15);
    expect((after.tier as Record<string, unknown>).id).toBe(before.tier?.id);
    expect(after.evidence).toEqual({ peak_paths: 15, gb_moved: 100 });
  });

  it('leaves the data out of a month in which nothing ran: the floor ends with the last path (0189 T21)', async () => {
    caller = OPERATOR;
    const res = await get(`/api/support/tenants/${TENANT_B}`);
    expect(res.status).toBe(200);
    const usage = res.body.usage as Record<string, unknown>;
    // 800 GB, and zero paths anywhere. This case held Medium until 2026-12-29,
    // as *"the floor ADR-0014 promises"*. The decision ends that floor *"when
    // the last path ends"*, and the owner chose the decision's rule (workplan
    // 0189 T21, F30): a month in which nothing ran used nothing. The meter
    // still shows, so the operator sees what counts again with the next path.
    expect((usage.tier as Record<string, unknown>).id).toBe('free');
    expect(usage.decided_by).toBe('both');
    expect(usage.evidence).toEqual({ peak_paths: 0, gb_moved: 800 });
    expect(usage.recorded_peak_paths).toBe(0);
    expect(usage.recorded_peak_at).toBeNull();
    expect(usage.paths_now).toBe(0);
    expect(usage.paths_by_state).toEqual({});
  });

  it('lets the data axis decide when it is the higher one, in a month with a path', async () => {
    // One path ran earlier this month, and none is held now: the month's mark
    // keeps the floor for the month. 800 GB clears Small's 500, so Medium.
    const conn = await driver.acquire();
    try {
      await conn.query(
        `INSERT INTO occupancy_peak (tenant_id, month, peak_paths, peak_at)
         VALUES ($1, date_trunc('month', now())::date, 1, TIMESTAMPTZ '2026-08-12T10:00:00Z')`,
        [TENANT_B],
      );
    } finally {
      await conn.release();
    }
    try {
      caller = OPERATOR;
      const res = await get(`/api/support/tenants/${TENANT_B}`);
      expect(res.status).toBe(200);
      const usage = res.body.usage as Record<string, unknown>;
      expect((usage.tier as Record<string, unknown>).id).toBe('medium');
      expect(usage.decided_by).toBe('data');
      expect(usage.evidence).toEqual({ peak_paths: 1, gb_moved: 800 });
      expect(usage.recorded_peak_paths).toBe(1);
      expect(usage.paths_now).toBe(0);
    } finally {
      const again = await driver.acquire();
      try {
        await again.query('DELETE FROM occupancy_peak WHERE tenant_id = $1', [TENANT_B]);
      } finally {
        await again.release();
      }
    }
  });

  it('adds numbers to the body, never words about what is moving', async () => {
    // The usage block is counts, a tier name from a fixed table, and two
    // timestamps. The boundary assertions above already run before this data
    // exists; this re-runs the load-bearing ones on the body that now carries
    // usage.
    caller = OPERATOR;
    const body = (await get(`/api/support/tenants/${TENANT_A}`)).text;
    expect(body).not.toContain(SECRET_REF);
    expect(body).not.toContain('someone@example.invalid');
    expect(body).not.toContain(DECISION_PROSE);
    expect(body).toContain('"usage"');
  });
});

/**
 * FINDING A PERSON, and the two reads it makes (owner request 2026-08-31).
 *
 * The widest read this surface performs: not one customer, all of them. The
 * owner asked for both halves recorded — the search, and the opening of a
 * result — so what is pinned here is that the log can describe them, which
 * before migration 0019 it could not.
 */
describe('finding a person, and recording that it happened', () => {
  /**
   * THE PEOPLE ARE PUT BACK BEFORE EACH CASE, and that is not belt and braces.
   *
   * "a read of nothing is not recorded as a read of somebody" empties the
   * platform to prove an empty answer is still logged — `DELETE FROM tenant`,
   * which CASCADES to `tenant_member` — and restores the tenants it removed.
   * Not the members: nothing needed them when that test was written.
   *
   * So these cases cannot assume `beforeAll`'s seed survived, and the failure
   * if they do is the worst kind: they pass alone and fail in the file, which
   * is exactly how this was found.
   */
  beforeEach(async () => {
    await rows('DELETE FROM tenant_member');
    await rows(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, joined_at)
       VALUES ($1,'sub-jan','jan@alpha.test','owner','active',now()),
              ($2,'sub-ana','ana@beta.test','admin','active',now()),
              ($1,'sub-gone','gone@alpha.test','admin','removed',now())`,
      [TENANT_A, TENANT_B],
    );
    // The log is cleared by the outer beforeEach, but the insert above runs
    // after it — nothing here writes to support_read, so no re-clear is needed.
  });

  it('searches across organisations and names the one each person is in', async () => {
    // The organisation is half the answer: "who are they" is not separable
    // from "and what are they on", and a result carrying only a uuid sends the
    // operator back to guessing.
    caller = OPERATOR;
    const res = await get('/api/support/people?q=jan');
    expect(res.status).toBe(200);
    expect(res.body.people).toHaveLength(1);
    expect(res.body.people[0].email).toBe('jan@alpha.test');
    expect(res.body.people[0].tenant_name).toBe('Alpha BV');
    // The subject, because it is the only thing that can address the right
    // account at the provider.
    expect(res.body.people[0].user_id).toBe('sub-jan');
  });

  it('records WHAT was searched for and HOW MANY came back', async () => {
    // "An operator ran a search" is a row nobody can audit: it cannot tell
    // somebody answering one email from somebody enumerating the customer base.
    caller = OPERATOR;
    await get('/api/support/people?q=alpha.test');
    expect(await searchLogRows()).toEqual([
      { view_name: 'people', tenant_id: null, query: 'alpha.test', result_count: 2 },
    ]);
  });

  it('finds somebody who was removed, and says so', async () => {
    // "This person used to be the owner" is most of a support conversation
    // about a lost account.
    caller = OPERATOR;
    const res = await get('/api/support/people?q=gone@');
    expect(res.status).toBe(200);
    expect(res.body.people[0].status).toBe('removed');
  });

  it('refuses fewer than two characters, and records nothing', async () => {
    caller = OPERATOR;
    const res = await get('/api/support/people?q=j');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'query_too_short',
      message:
        "Search for at least 2 characters — a shorter one matches everybody, and every customer's people is not an answer to a blank box.",
    });
    expect(await logRows()).toEqual([]);
  });

  it('treats a wildcard as a character, not as a wider search', async () => {
    // `%%` would otherwise match everybody — a large surprise on a screen where
    // the difference is "one person" versus "every customer's people".
    caller = OPERATOR;
    const res = await get('/api/support/people?q=%25%25');
    expect(res.status).toBe(200);
    expect(res.body.people).toEqual([]);
  });

  it('shows a non-operator nobody, and writes nothing for them', async () => {
    caller = NOT_OPERATOR;
    const res = await get('/api/support/people?q=jan');
    expect(res.status).toBe(200);
    expect(res.body.people).toEqual([]);
    expect(await logRows()).toEqual([]);
  });

  it('records opening an account against the organisation that person is in', async () => {
    caller = OPERATOR;
    const res = await request(app)
      .post(`/api/support/people/${TENANT_A}/sub-jan/opened`)
      .set('Authorization', 'Bearer stub');
    expect(res.status).toBe(204);
    expect(await searchLogRows()).toEqual([
      { view_name: 'person', tenant_id: TENANT_A, query: null, result_count: null },
    ]);
  });

  it('refuses a pair that was never related, rather than logging a lie', async () => {
    // Not about authorisation — the log's INSERT is already gated on being an
    // operator. A row naming a tenant and a subject who were never connected is
    // a false entry in the one record standing in for the consent that was
    // dropped.
    caller = OPERATOR;
    const res = await request(app)
      .post(`/api/support/people/${TENANT_B}/sub-jan/opened`)
      .set('Authorization', 'Bearer stub');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'member_not_found', message: 'No such person' });
    expect(await logRows()).toEqual([]);
  });

  it('refuses an organisation id that is not one, before anything is read', async () => {
    caller = OPERATOR;
    const res = await request(app)
      .post('/api/support/people/not-a-uuid/sub-jan/opened')
      .set('Authorization', 'Bearer stub');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'invalid_path',
      message: 'tenantId must be one uuid, and userId must be a subject',
    });
    expect(await logRows()).toEqual([]);
  });
});

describe('money to give back (0111; the owner, 2026-10-11)', () => {
  /** A credit note of 4.00 on an invoice of 12.00 of Beta, both in the books, its money said as `shape`. */
  async function creditNote(n: number, shape: 'by_hand' | 'late'): Promise<string> {
    const invoice = `5f5c0000-e29b-41d4-a716-4466554423${String(n).padStart(2, '0')}`;
    const note = `5f5c0000-e29b-41d4-a716-4466554424${String(n).padStart(2, '0')}`;
    for (const [id, kind, total, corrects] of [
      [invoice, 'invoice', 1200, null],
      [note, 'credit_note', -400, invoice],
    ] as const) {
      await rows(
        `INSERT INTO invoice (id, tenant_id, period_start, period_end, status, total, reference, kind, credited_invoice_id)
         VALUES ($1, $2, DATE '2026-10-01', DATE '2026-10-31', 'draft', $3, $4, $5, $6)`,
        [id, TENANT_B, total, `ownpace-${id}`, kind, corrects],
      );
      await rows(
        `UPDATE invoice SET status = 'sent', invoice_number = $2, invoice_date = DATE '2026-10-01', moneybird_id = $3,
                moneybird_administration_id = '123456789012345678', sent_at = now() WHERE id = $1`,
        [id, `2026-9${String(n).padStart(2, '0')}${kind === 'invoice' ? '1' : '2'}`, `9${n}${kind === 'invoice' ? 1 : 2}`],
      );
    }
    if (shape === 'by_hand') {
      await rows(`UPDATE invoice SET money_back = 'by_hand', money_back_at = now() WHERE id = $1`, [note]);
    } else {
      await rows(
        `UPDATE invoice SET money_back = 'refunded', money_back_at = now() - interval '8 days', refund_id = 're_late',
                refund_cents = 300 WHERE id = $1`,
        [note],
      );
      await rows(`UPDATE invoice SET refund_status = 'queued', refund_late_said_at = now() WHERE id = $1`, [note]);
    }
    return note;
  }

  let byHand: string;
  let late: string;
  beforeAll(async () => {
    byHand = await creditNote(1, 'by_hand');
    late = await creditNote(2, 'late');
  });

  const post = (path: string) => request(app).post(path).set('Authorization', 'Bearer stub');

  it('serves what is owed back by hand and what is watched, and records one read with no organisation', async () => {
    caller = OPERATOR;
    const res = await get('/api/support/money-to-give-back');
    expect(res.status).toBe(200);
    expect(
      (res.body.items as Array<Record<string, unknown>>).map((i) => [i.creditNoteId, i.reason, i.cents, i.organisation]),
    ).toEqual([
      // Oldest first, by when the push said it: the by-hand one was written down first.
      [byHand, 'by_hand', 400, 'Beta BV'],
      [late, 'refund_late', 300, 'Beta BV'],
    ]);
    expect(await logRows()).toEqual([{ operator_user_id: OPERATOR, tenant_id: null, view_name: 'money_to_give_back' }]);
  });

  it('marks one paid back once; a late refund takes no mark; an unknown one is not found', async () => {
    caller = OPERATOR;
    expect((await post(`/api/support/money-to-give-back/${byHand}/given-back`)).status).toBe(204);
    // Each refusal in the one shape (workplan 0182 T3): a code, and the sentence it said.
    const again = await post(`/api/support/money-to-give-back/${byHand}/given-back`);
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: 'already_given_back', message: 'It was marked given back before' });
    const lateOne = await post(`/api/support/money-to-give-back/${late}/given-back`);
    expect(lateOne.status).toBe(409);
    expect(lateOne.body).toEqual({
      error: 'late_refund',
      message: 'A late refund takes no mark: it leaves the list when Mollie ends it',
    });
    const absent = await post(`/api/support/money-to-give-back/${ABSENT}/given-back`);
    expect(absent.status).toBe(404);
    expect(absent.body).toEqual({ error: 'credit_note_not_found', message: 'No such credit note to give back' });
    const malformed = await post('/api/support/money-to-give-back/not-a-uuid/given-back');
    expect(malformed.status).toBe(400);
    expect(malformed.body).toEqual({ error: 'invalid_path', message: 'creditNoteId must be one uuid' });
    expect(await rows('SELECT invoice_id, given_back_by FROM money_given_back')).toEqual([
      { invoice_id: byHand, given_back_by: OPERATOR },
    ]);
    // A mark is its own record; no read is logged for it.
    expect(await logRows()).toEqual([]);
  });

  it('tells a non-operator nothing, lets them mark nothing, and writes nothing about them', async () => {
    caller = NOT_OPERATOR;
    const res = await get('/api/support/money-to-give-back');
    expect(res.body.items).toEqual([]);
    expect((await post(`/api/support/money-to-give-back/${late}/given-back`)).status).toBe(404);
    expect(await logRows()).toEqual([]);
  });

  it('refuses a request with no subject', async () => {
    caller = undefined;
    expect((await get('/api/support/money-to-give-back')).status).toBe(401);
    expect((await post(`/api/support/money-to-give-back/${byHand}/given-back`)).status).toBe(401);
  });
});

describe("an organisation's address changes, counted and never named (workplan 0168 D7)", () => {
  it('serves how many rows and how many confirmed, no address, recorded as the one read', async () => {
    await rows(
      `INSERT INTO address_change (tenant_id, old_key, old_address, new_address, state, set_by, confirmed_by, confirmed_at)
       VALUES ($1, 'ab@gmail.com', 'a.b@gmail.com', 'ab@example.org', 'confirmed', 's', 's', now()),
              ($1, 'cd@example.net', 'cd@example.net', 'cd@example.org', 'proposed', 's', NULL, NULL)`,
      [TENANT_A],
    );
    try {
      caller = OPERATOR;
      const res = await get(`/api/support/tenants/${TENANT_A}`);
      expect(res.status).toBe(200);
      expect(res.body.addressChanges).toEqual({ rows: 2, confirmed: 1 });
      for (const address of ['gmail.com', 'example.net', 'ab@example.org', 'cd@example.org']) {
        expect(res.text).not.toContain(address);
      }
      expect(await logRows()).toEqual([{ operator_user_id: OPERATOR, tenant_id: TENANT_A, view_name: 'tenant' }]);
    } finally {
      await rows(`DELETE FROM address_change WHERE tenant_id = $1`, [TENANT_A]);
    }
  });
});

describe("an organisation's lists of who writes, counted and never named (workplan 0188 D4)", () => {
  it('serves how many lists and how many senders, no sender, recorded as the one read', async () => {
    await rows(`INSERT INTO correspondent_list (tenant_id, anchor_id, mapping_id, consented_by, notice) VALUES ($1, $2, $2, 'sub-somebody', '2026-12-25')`, [
      TENANT_A,
      MAPPING_A,
    ]);
    await rows(
      `INSERT INTO correspondent (tenant_id, anchor_id, sender_key, kind, display_name, domain, list_id)
       VALUES ($1, $2, 'list:news.shop.example', 'list', 'The Shop', 'shop.example', 'news.shop.example'),
              ($1, $2, 'auto:bank.example', 'automated', 'Bank', 'bank.example', NULL)`,
      [TENANT_A, MAPPING_A],
    );
    try {
      caller = OPERATOR;
      const res = await get(`/api/support/tenants/${TENANT_A}`);
      expect(res.status).toBe(200);
      expect(res.body.correspondents).toEqual({ lists: 1, senders: 2 });
      for (const named of ['shop.example', 'bank.example', 'The Shop', 'sub-somebody']) {
        expect(res.text).not.toContain(named);
      }
      expect(await logRows()).toEqual([{ operator_user_id: OPERATOR, tenant_id: TENANT_A, view_name: 'tenant' }]);

      // An organisation with no list has none, said as two zeroes.
      const other = await get(`/api/support/tenants/${TENANT_B}`);
      expect(other.status).toBe(200);
      expect(other.body.correspondents).toEqual({ lists: 0, senders: 0 });
    } finally {
      await rows(`DELETE FROM correspondent_list WHERE tenant_id = $1`, [TENANT_A]);
    }
  });
});

describe('a time leaves as the description promises one (0143 T2d)', () => {
  // A raw statement answers a time as PostgreSQL writes it (`2026-08-14
  // 09:30:00.123456+00`), and these routes read with nothing else. Until
  // 2026-12-24 that text went to the screen as it was. Every field the
  // description calls a `date-time` is asked for here with a value in it, so
  // a new one that its route sends raw fails in the row of its own schema.
  const GAMMA = '5f5c0000-e29b-41d4-a716-446655442205';
  const CONN_G = '5f5c0000-e29b-41d4-a716-446655442215';
  const BOX_G = '5f5c0000-e29b-41d4-a716-446655442225';
  const MAPPING_G = '5f5c0000-e29b-41d4-a716-446655442235';
  const ERASED_LATER = '5f5c0000-e29b-41d4-a716-446655442206';
  const KEPT_INVOICE = '5f5c0000-e29b-41d4-a716-446655442242';
  /** To the microsecond, as the database keeps it, and as an answer says it. */
  const KEPT = '2026-08-14 09:30:00.123456+00';
  const SAID = '2026-08-14T09:30:00.123Z';

  type Schema = { properties: Record<string, { format?: string }> };
  const { schemas } = (
    parseYaml(readFileSync(join(import.meta.dirname, '../../docs/openapi.yaml'), 'utf-8')) as {
      components: { schemas: Record<string, Schema> };
    }
  ).components;
  const described = (schema: string, format: 'date-time' | 'date'): string[] =>
    Object.entries(schemas[schema]?.properties ?? {})
      .filter(([, field]) => field.format === format)
      .map(([name]) => name);

  beforeAll(async () => {
    await rows('INSERT INTO tenant (id, name, status, created_at) VALUES ($1, $2, $3, $4::timestamptz)', [
      GAMMA,
      'Gamma BV',
      'closed',
      KEPT,
    ]);
    await rows(
      `INSERT INTO tenant_closure (tenant_id, closed_at, purge_after, closed_by)
       VALUES ($1, $2::timestamptz, $2::timestamptz, 'sub-g')`,
      [GAMMA, KEPT],
    );
    // A hold outlives a close, so one organisation has every time there is.
    await rows(
      `INSERT INTO organisation_hold (tenant_id, started_at, started_by) VALUES ($1, $2::timestamptz, $3)`,
      [GAMMA, KEPT, OPERATOR],
    );
    await rows(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, invited_at, joined_at)
       VALUES ($1, 'sub-g', 'gita@gamma.test', 'owner', 'active', $2::timestamptz, $2::timestamptz)`,
      [GAMMA, KEPT],
    );
    await rows(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref, created_at, updated_at)
       VALUES ($1, $2, 'source', 'imap', 'Gamma mail', '{}'::jsonb, 'connected', $3, $4::timestamptz, $4::timestamptz)`,
      [CONN_G, GAMMA, SECRET_REF, KEPT],
    );
    await rows(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
       VALUES ($1, $2, $3, 'user', 'gita@example.invalid')`,
      [BOX_G, GAMMA, CONN_G],
    );
    await rows(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name, created_at, updated_at)
       VALUES ($1, $2, $3, 'active', 'Gamma migration', $4::timestamptz, $4::timestamptz)`,
      [MAPPING_G, GAMMA, BOX_G, KEPT],
    );
    await rows(
      `INSERT INTO migration_status
         (id, tenant_id, mapping_id, domain, state, started_at, updated_at, completed_at)
       VALUES (gen_random_uuid(), $1, $2, 'email', 'completed', $3::timestamptz, $3::timestamptz, $3::timestamptz)`,
      [GAMMA, MAPPING_G, KEPT],
    );
    await rows(
      `INSERT INTO run (id, tenant_id, mapping_id, kind, status, created_at)
       VALUES (gen_random_uuid(), $1, $2, 'incremental', 'succeeded', $3::timestamptz)`,
      [GAMMA, MAPPING_G, KEPT],
    );
    await rows(
      `INSERT INTO invoice (id, tenant_id, period_start, period_end, status, total, currency, paid_at)
       VALUES (gen_random_uuid(), $1, DATE '2026-07-01', DATE '2026-07-31', 'paid', 42.50, 'EUR', $2::timestamptz)`,
      [GAMMA, KEPT],
    );
    // An erasure of its own, later than the one above and so first in its
    // lists: a completed record is kept as it was written (managed 0074).
    await rows(
      `INSERT INTO invoice (id, tenant_id, billed_to_name, period_start, period_end, status, total, currency, paid_at)
       VALUES ($1, NULL, 'Delta BV', DATE '2026-06-01', DATE '2026-06-30', 'paid', 99.00, 'EUR', $2::timestamptz)`,
      [KEPT_INVOICE, KEPT],
    );
    await rows(
      `INSERT INTO erasure_record
         (tenant_ref, requested_at, window_days, purged_at, retained_invoice_ids, invoice_numbers)
       VALUES ($1, $2::timestamptz, 0, $2::timestamptz, ARRAY[$3::uuid], ARRAY['2026-0011'])`,
      [tenantRef(ERASED_LATER), KEPT, KEPT_INVOICE],
    );
  });

  type Answer = Record<string, unknown>;
  const body = async (path: string): Promise<Record<string, Answer & Answer[]>> => {
    caller = OPERATOR;
    const res = await get(`/api/support${path}`);
    expect(res.status).toBe(200);
    return res.body as Record<string, Answer & Answer[]>;
  };
  const organisation = () => body(`/tenants/${GAMMA}`);
  const migration = () => body(`/migrations/${MAPPING_G}`);

  it.each<[string, string, () => Promise<Answer | undefined>]>([
    ['an organisation in the list', 'SupportTenant', async () => (await body('/tenants')).tenants?.find((t) => t.tenant_id === GAMMA)],
    ["an organisation's own page", 'SupportTenant', async () => (await organisation()).tenant],
    ['a connection', 'SupportConnection', async () => (await organisation()).connections?.[0]],
    ['a migration in its list', 'SupportMigration', async () => (await organisation()).migrations?.[0]],
    ['an invoice', 'SupportInvoice', async () => (await organisation()).invoices?.[0]],
    ['a member', 'SupportTenantMember', async () => (await organisation()).members?.[0]],
    ["a migration's own page", 'SupportMigration', async () => (await migration()).migration],
    ['one data type of it', 'SupportMigrationDomain', async () => (await migration()).domains?.[0]],
    ['a person found', 'SupportPerson', async () => (await body('/people?q=gita')).people?.[0]],
    ['an invoice an erasure kept', 'SupportRetainedInvoice', async () => (await body('/retained-invoices')).invoices?.[0]],
  ])('%s', async (_what, schema, read) => {
    const answer = await read();
    const moments = described(schema, 'date-time');
    expect(moments, `${schema} describes no date-time`).not.toEqual([]);
    expect(Object.fromEntries(moments.map((name) => [name, answer?.[name]]))).toEqual(
      Object.fromEntries(moments.map((name) => [name, SAID])),
    );
    // A day is a day, wherever it is read: never a moment made of it.
    for (const name of described(schema, 'date')) expect(answer?.[name], name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("an erasure's numbers", async () => {
    expect((await body('/retained-invoices')).numbers?.[0]).toMatchObject({ erasure_requested_at: SAID, purged_at: SAID });
  });

  it("when the month's peak was reached, and null while nothing raised it", async () => {
    const peakOf = async () => ((await organisation()).usage as Answer).recorded_peak_at;
    expect(await peakOf()).toBeNull();
    await rows(
      `INSERT INTO occupancy_peak (tenant_id, month, peak_paths, peak_at)
       VALUES ($1, date_trunc('month', now() AT TIME ZONE 'UTC')::date, 1, $2::timestamptz)`,
      [GAMMA, KEPT],
    );
    expect(await peakOf()).toBe(SAID);
  });

  it('no time is null made into a day in 1970: a member nobody invited has none', async () => {
    const [jan] = (await body(`/tenants/${TENANT_A}`)).members?.filter((m) => m.user_id === 'sub-jan') ?? [];
    expect(jan).toMatchObject({ invited_at: null, joined_at: expect.stringMatching(/^\d{4}-.*T.*Z$/) });
  });
});
