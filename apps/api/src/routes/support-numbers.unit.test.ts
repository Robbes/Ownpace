// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE NUMBERS ON THE SUPPORT PAGE (`GET /api/support/numbers`; workplans 0183
 * and 0184; the owner, 2026-12-21: *"Also do a small stats in the UI: i need
 * it before golive to have some idea of number of visitors. Also record them
 * for the www site (if you did not do so already)."*).
 *
 * The route serves an operator two things, both counts and nothing that names
 * anyone:
 *
 *  - the website's visits per day for the 28 days ending today (UTC), from the
 *    day totals `site-visits.sh` writes into `site_visit_day` (managed
 *    migration 0073), oldest first, a day with no row left out rather than
 *    made a zero, a day last counted before it ended marked as so far (today,
 *    which `site-visits.sh --today` counts every ten minutes), and when the
 *    site was last counted, over every day kept;
 *  - the service's own counts, as `operator.sh numbers` makes them
 *    (`apps/api/src/scripts/operator-numbers.ts`): the same fixture read by
 *    both gives the same numbers.
 *
 * What is held besides: a caller who is no operator is answered as the hold's
 * doors answer one, `404 route_not_found`, decided by the database (the views'
 * operator predicate), never by a check in the route; the read runs in a READ
 * ONLY transaction; and the table is the view's alone, `app_user` holds no
 * privilege on it.
 *
 * PGlite as `app_user`, both migration chains, and only `authenticateSubject`
 * stubbed, as `support-routes.unit.test.ts` does. Every date is placed from
 * the moment the test runs, because the views count back from `now()`.
 * UUID family 0184c000-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { sql } from 'drizzle-orm';
import { pgliteDriver, runMigrations, withSubject } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { NUMBERS_TRANSACTION, readNumbers, type ReadRows } from '../scripts/operator-numbers.ts';

const HOME = '0184c000-e29b-41d4-a716-446655440001';
const SECOND = '0184c000-e29b-41d4-a716-446655440002';
const OLD = '0184c000-e29b-41d4-a716-446655440003';
const OWN = '0184c000-e29b-41d4-a716-446655440004';
const SOURCE = '0184c000-e29b-41d4-a716-446655440011';
const TARGET = '0184c000-e29b-41d4-a716-446655440012';
const SOURCE_BOX = '0184c000-e29b-41d4-a716-446655440021';
const TARGET_BOX = '0184c000-e29b-41d4-a716-446655440022';
const MAPPING = '0184c000-e29b-41d4-a716-446655440031';

const OPERATOR = 'op-subject-0184c0';
const NOT_OPERATOR = 'ordinary-subject-0184c0';

let driver: LedgerDriver;
/** The owner connection, as the fixture and `operator.sh` reach the database: no drop to `app_user`. */
let asOwner: LedgerDriver;
/** Set per case: the subject sign-in is stood in for, or undefined for none. */
let caller: string | undefined;

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  return {
    ...actual,
    authenticateSubject: (req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (caller === undefined) return void res.status(401).json({ error: 'not_signed_in', message: 'stood in' });
      Object.assign(req, { userId: caller });
      next();
    },
    getDbPool: () => driver,
  };
});

const supportModule = await import('./support.ts');
const app = express();
app.use(express.json());
app.use('/api/support', supportModule.default);

const DAY_MS = 86_400_000;
const daysAgo = (days: number): string => new Date(Date.now() - days * DAY_MS).toISOString();
/** A UTC day, `YYYY-MM-DD`, this many days before today's. */
const utcDay = (daysBefore: number): string => new Date(Date.now() - daysBefore * DAY_MS).toISOString().slice(0, 10);

async function owner(text: string, params: readonly unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await asOwner.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

async function member(tenantId: string, userId: string, email: string, status: string, days: number): Promise<void> {
  const at = daysAgo(days);
  await owner(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, origin, invited_at, joined_at, created_at)
     VALUES ($1, $2, $3, 'admin', $4, 'invited', $5, $6, $5)`,
    [tenantId, userId, email, status, at, status === 'active' ? at : null],
  );
}

async function accessRequest(email: string, state: string, days: number, tenantId: string | null = null): Promise<void> {
  await owner(
    `INSERT INTO access_request (email, name, state, tenant_id, decided_by, decided_at, created_at)
     VALUES ($1, 'Somebody Named', $2, $3, $4, $5, $6)`,
    [email, state, tenantId, state === 'open' ? null : OPERATOR, state === 'open' ? null : daysAgo(days - 1), daysAgo(days)],
  );
}

/** What a refusal says, the database's words with drizzle's, or null when it went through. */
const refusal = (work: Promise<unknown>): Promise<string | null> =>
  work.then(
    () => null,
    (e: Error & { cause?: Error }) => `${e.message} ${e.cause?.message ?? ''}`,
  );

/** One day of the site, as `site-visits.sh` writes it over the owner connection. */
async function siteDay(daysBefore: number, visits: number, pageViews: number, notFound: number, countedAt: string): Promise<void> {
  await owner(
    `INSERT INTO site_visit_day (day, visits, page_views, not_found, counted_at) VALUES ($1::date, $2, $3, $4, $5)`,
    [utcDay(daysBefore), visits, pageViews, notFound, countedAt],
  );
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  asOwner = { ...driver, role: undefined };
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });

  for (const [id, name, status, days] of [
    [HOME, 'Home organisation', 'active', 3],
    [SECOND, 'Second organisation', 'active', 10],
    [OLD, 'Old and closed', 'closed', 40],
    [OWN, 'Own test', 'active', 2],
  ] as const) {
    await owner(`INSERT INTO tenant (id, name, status, created_at) VALUES ($1, $2, $3, $4)`, [id, name, status, daysAgo(days)]);
  }
  await owner(`INSERT INTO platform_operator (user_id, email) VALUES ($1, 'owner@example.invalid')`, [OPERATOR]);

  await member(HOME, 'sub-member-a', 'member-a@example.invalid', 'active', 3);
  await member(HOME, 'pending:0184c000-0000-4000-8000-000000000001', 'member-b@example.invalid', 'invited', 1);
  await member(SECOND, 'sub-member-c', 'member-c@example.invalid', 'active', 10);
  await member(OLD, 'sub-member-d', 'member-d@example.invalid', 'removed', 40);
  await member(OWN, OPERATOR, 'owner@example.invalid', 'active', 2);
  await member(SECOND, 'sub-owner-elsewhere', 'Owner@Example.invalid ', 'active', 9);

  await accessRequest('asker-1@example.invalid', 'open', 1);
  await accessRequest('asker-2@example.invalid', 'granted', 5, HOME);
  await accessRequest('asker-3@example.invalid', 'declined', 20);
  await accessRequest('asker-4@example.invalid', 'declined', 45);

  await owner(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES
       ($1, $3, 'source', 'imap', 'a source', '{}'::jsonb, 'connected'),
       ($2, $3, 'target', 'jmap', 'a target', '{}'::jsonb, 'connected')`,
    [SOURCE, TARGET, HOME],
  );
  await owner(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES
       ($1, $3, $4, 'user', 'member-a@example.invalid'),
       ($2, $3, $5, 'user', 'member-a@target.example.invalid')`,
    [SOURCE_BOX, TARGET_BOX, HOME, SOURCE, TARGET],
  );
  await owner(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status)
     VALUES ($1, $2, $3, $4, 'active')`,
    [MAPPING, HOME, SOURCE_BOX, TARGET_BOX],
  );
  for (const [status, days] of [
    ['succeeded', 2],
    ['succeeded', 35],
    ['failed', 8],
    ['queued', 0.5],
  ] as const) {
    await owner(`INSERT INTO run (tenant_id, mapping_id, kind, status, created_at) VALUES ($1, $2, 'incremental', $3, $4)`, [
      HOME,
      MAPPING,
      status,
      daysAgo(days),
    ]);
  }
  for (const [state, days] of [
    ['done', 4],
    ['failed', 12],
    ['running', 0.1],
  ] as const) {
    await owner(
      `INSERT INTO verification_run (tenant_id, mapping_id, state, started_at, finished_at) VALUES ($1, $2, $3, $4, $5)`,
      [HOME, MAPPING, state, daysAgo(days), state === 'running' ? null : daysAgo(days)],
    );
  }
}, 120_000);

afterAll(async () => {
  await driver?.end?.();
});

describe('who may read the numbers', () => {
  it('a caller who is no operator: 404 route_not_found, the answer the hold gives one, and no number', async () => {
    caller = NOT_OPERATOR;
    const res = await request(app).get('/api/support/numbers');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'route_not_found', message: 'There is nothing at this address.' });
  });

  it('a request sign-in let through with no subject on it: 401 not_signed_in', async () => {
    caller = '';
    const res = await request(app).get('/api/support/numbers');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('not_signed_in');
  });

  it('the table of day totals is the view’s alone: app_user, operator or not, reads no row of it and writes none', async () => {
    const conn = await driver.acquire();
    try {
      const privileges = await conn.query<{ p: string }>(
        `SELECT p FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS p
          WHERE has_table_privilege('app_user', 'public.site_visit_day', p)`,
      );
      expect(privileges.rows).toEqual([]);
    } finally {
      await conn.release();
    }
    for (const statement of [
      'SELECT count(*) FROM public.site_visit_day',
      `INSERT INTO public.site_visit_day (day, visits, page_views, not_found) VALUES ('2026-01-01', 1, 1, 0)`,
    ]) {
      expect(await refusal(withSubject(driver, OPERATOR, (db) => db.execute(sql.raw(statement)))), statement).toMatch(
        /permission denied/,
      );
    }
  });
});

describe('on a deployment that never counted its site (the OTA stack)', () => {
  it('serves no day and no last count, and still the service’s counts', async () => {
    caller = OPERATOR;
    const res = await request(app).get('/api/support/numbers');
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.site.days).toEqual([]);
    expect(res.body.site.lastCountedAt).toBeNull();
    expect(res.body.site.from).toBe(utcDay(27));
    expect(res.body.site.to).toBe(utcDay(0));
    expect(res.body.app.organisations.length).toBeGreaterThan(0);
  });
});

describe('an operator reads the site’s days and the service’s counts', () => {
  /** The newest write of all, now: an old day a later run wrote again. */
  const NEWEST = new Date().toISOString();
  /** Today's count, a minute before: written before today ended, so today is "so far". */
  const TODAY_COUNTED = new Date(Date.parse(NEWEST) - 60_000).toISOString();
  /** Midnight UTC this morning: the end of yesterday, so every day before today was counted whole. */
  const MIDNIGHT = `${utcDay(0)}T00:00:00.000Z`;

  beforeAll(async () => {
    await siteDay(0, 2, 3, 0, TODAY_COUNTED); // today, so far
    await siteDay(1, 7, 11, 1, MIDNIGHT);
    await siteDay(5, 4, 9, 0, MIDNIGHT);
    await siteDay(27, 1, 1, 0, MIDNIGHT); // the first day of the 28
    await siteDay(28, 9, 9, 9, MIDNIGHT); // the day before them: not served
    await siteDay(40, 3, 5, 2, NEWEST);
  });

  it('serves the 28 days ending today (UTC), oldest first, a day with no row left out, a day counted before it ended as so far, and when the site was last counted', async () => {
    caller = OPERATOR;
    const res = await request(app).get('/api/support/numbers');
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.site).toEqual({
      from: utcDay(27),
      to: utcDay(0),
      days: [
        { day: utcDay(27), visits: 1, pageViews: 1, notFound: 0, soFar: false },
        { day: utcDay(5), visits: 4, pageViews: 9, notFound: 0, soFar: false },
        { day: utcDay(1), visits: 7, pageViews: 11, notFound: 1, soFar: false },
        { day: utcDay(0), visits: 2, pageViews: 3, notFound: 0, soFar: true },
      ],
      lastCountedAt: NEWEST,
    });
    expect(Date.parse(res.body.readAt)).toBeGreaterThan(Date.now() - 60_000);
  });

  it('counts the service as operator.sh numbers does: the same fixture, the same numbers', async () => {
    caller = OPERATOR;
    const res = await request(app).get('/api/support/numbers');
    expect(res.status, JSON.stringify(res.body)).toBe(200);

    const conn = await asOwner.acquire();
    try {
      await conn.query(NUMBERS_TRANSACTION);
      const read: ReadRows = async <R,>(text: string, params?: readonly unknown[]) => (await conn.query<R>(text, params)).rows;
      const { readAt: _readAt, ...command } = await readNumbers(read, new Date(res.body.readAt as string));
      expect(res.body.app).toEqual(command);
    } finally {
      await conn.query('ROLLBACK');
      await conn.release();
    }
    // And the fixture is the one the command's own test counts, so the parity is not between two empties.
    expect(res.body.app.organisations).toEqual([
      { state: 'active', all: 3, last30: 3, last7: 2 },
      { state: 'closed', all: 1, last30: 0, last7: 0 },
    ]);
    expect(res.body.app.organisationsWithAnOperator).toBe(2);
    expect(res.body.app.operatorMemberships).toBe(2);
    expect(res.body.app.accessRequests).toEqual([
      { state: 'declined', all: 2, last30: 1, last7: 0 },
      { state: 'granted', all: 1, last30: 1, last7: 1 },
      { state: 'open', all: 1, last30: 1, last7: 1 },
    ]);
  });

  it('names nobody: no organisation, address, subject or id in what it serves', async () => {
    caller = OPERATOR;
    const res = await request(app).get('/api/support/numbers');
    const text = JSON.stringify(res.body);
    for (const never of ['@', 'example.invalid', 'Somebody Named', 'Home organisation', 'Second organisation', 'Old and closed', 'Own test', 'sub-', 'pending:', OPERATOR, '0184c000']) {
      expect(text, never).not.toContain(never);
    }
  });

  it('reads in a READ ONLY transaction: a write after it is refused by Postgres', async () => {
    const readSupportNumbers = supportModule.readSupportNumbers;
    expect(typeof readSupportNumbers, 'support.ts exports readSupportNumbers').toBe('function');
    const said = await refusal(
      withSubject(driver, OPERATOR, async (db) => {
        expect(await readSupportNumbers(db)).not.toBeNull();
        await db.execute(sql`INSERT INTO public.support_read (operator_user_id, view_name) VALUES (${OPERATOR}, 'tenants')`);
      }),
    );
    expect(said).toMatch(/read-only transaction/);
  });
});
