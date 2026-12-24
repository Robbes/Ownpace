// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A TIME AN OPERATOR READS, FROM A REAL DATABASE (workplan 0143 T2d).
 *
 * The operator's pages read with raw statements, and those answer a time as
 * PostgreSQL writes it. Until 2026-12-24 that text went to the screen as it
 * was, where the API's description promises a `date-time`.
 * `support-routes.unit.test.ts` holds each answer on the in-process database,
 * whose clock is always UTC. A server writes a time by its session's clock,
 * with that clock's offset behind it: `2026-08-14 15:00:00.123456+05:30`. So
 * the sessions of this file keep a clock five and a half hours off, and every
 * read an operator's page makes is asked of the served API:
 *
 *  1. every value the description calls a `date-time` is one, whoever's row it
 *     is in. Which values those are is read from the description, so one it
 *     gains is asked for here from that day on;
 *  2. this file's own rows hold every such time, and each says the instant
 *     that was written, whatever the clock. The hold on the platform is begun
 *     and lifted through its own door, and its times are the database's.
 *
 * UUID family: 0143d206-e29b-41d4-a716-44665544xxxx.
 */

process.env.JWT_SECRET = 'test-secret-for-integration-tests';

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join } from 'node:path';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { tenantRef } from '@openmig/managed';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

/** The application's role, on a clock of its own: half an hour off the hour, so no offset is lost by rounding. */
const appUserUrl = (u: string): string => {
  const url = new URL(u);
  url.username = 'app_user';
  url.password = 'app_password';
  url.searchParams.set('options', '-c TimeZone=Asia/Kolkata');
  return url.toString();
};
process.env.APP_DATABASE_URL = appUserUrl(PG);

import app from '../index.ts';
import { specChecker, type Schema } from '../__tests__/doors-that-start-work.ts';

const P = '0143d206-e29b-41d4-a716-4466554400';
const HELD = `${P}01`;
/** Erased: its receipt and an invoice are all that is left, and it is no row in `tenant`. */
const ERASED = `${P}02`;
const CONNECTION = `${P}11`;
const BOX = `${P}21`;
const MIGRATION = `${P}31`;
const KEPT_INVOICE = `${P}42`;
const OPERATOR = 'operator-subject-0143d206';
const MEMBER = 'member-subject-0143d206';
const MEMBER_EMAIL = 'gita@0143d206.example.test';

/** When everything of this file happened: to the microsecond as the database keeps it, and as an answer says it. */
const KEPT = '2026-08-14 09:30:00.123456+00';
const SAID = '2026-08-14T09:30:00.123Z';

const SPEC = specChecker(join(import.meta.dirname, '../../docs/openapi.yaml'));

/** ISO 8601, which is what a `date-time` is. */
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

interface Told {
  readonly at: string;
  readonly value: unknown;
}

/** Every value of an answer that the description calls a `date-time`, by where it stands. */
function timesIn(schema: Schema, value: unknown, at = ''): Told[] {
  if (typeof schema.$ref === 'string') return timesIn(SPEC.resolve(schema.$ref), value, at);
  if (value === null || value === undefined) return [];
  if (schema.format === 'date-time') return [{ at, value }];
  if (Array.isArray(value)) return value.flatMap((v) => timesIn((schema.items ?? {}) as Schema, v, `${at}[]`));
  if (typeof value !== 'object') return [];
  const properties = (schema.properties ?? {}) as Record<string, Schema>;
  return Object.entries(value).flatMap(([key, v]) => timesIn(properties[key] ?? {}, v, `${at}.${key}`));
}

/** Every place where the description promises one. */
function timesPromised(schema: Schema, at = ''): string[] {
  if (typeof schema.$ref === 'string') return timesPromised(SPEC.resolve(schema.$ref), at);
  if (schema.format === 'date-time') return [at];
  const properties = Object.entries((schema.properties ?? {}) as Record<string, Schema>);
  return [
    ...(schema.items ? timesPromised(schema.items as Schema, `${at}[]`) : []),
    ...properties.flatMap(([key, s]) => timesPromised(s, `${at}.${key}`)),
  ];
}

const bearer = (sub: string, claims: Record<string, unknown> = {}): string =>
  `Bearer ${jwt.sign({ sub, email: `${sub}@example.test`, email_verified: true, ...claims }, process.env.JWT_SECRET!)}`;

describe('a time an operator reads', () => {
  let owner: Pool;
  const request = supertest(app);

  const cleanUp = async () => {
    await owner.query('DELETE FROM erasure_record WHERE tenant_ref = $1', [tenantRef(ERASED)]);
    await owner.query('DELETE FROM invoice WHERE id = $1 OR tenant_id = $2', [KEPT_INVOICE, HELD]);
    await owner.query('DELETE FROM tenant WHERE id = $1', [HELD]);
    await owner.query('DELETE FROM platform_pause WHERE started_by = $1', [OPERATOR]);
    await owner.query('DELETE FROM support_read WHERE operator_user_id = $1', [OPERATOR]);
    await owner.query('DELETE FROM platform_operator WHERE user_id = $1', [OPERATOR]);
  };

  /** An answer, and its schema in the description. */
  const read = async (door: string, path = door, who = bearer(OPERATOR)): Promise<{ body: never; schema: Schema }> => {
    const res = await request.get(path).set('Authorization', who);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const { schema } = SPEC.responseSchema({ name: door, method: 'get', path, spec: door, accepted: 200 }, '200');
    return { body: res.body as never, schema };
  };

  beforeAll(async () => {
    owner = new Pool({ connectionString: PG });
    await cleanUp();
    await owner.query(`INSERT INTO platform_operator (user_id, email) VALUES ($1, 'op-0143d206@example.test')`, [OPERATOR]);
    // One organisation with every time there is: closed, and held before that.
    await owner.query(`INSERT INTO tenant (id, name, status, created_at) VALUES ($1, 'Gamma 0143d206', 'closed', $2)`, [HELD, KEPT]);
    await owner.query(
      `INSERT INTO tenant_closure (tenant_id, closed_at, purge_after, closed_by) VALUES ($1, $2::timestamptz, $2::timestamptz, $3)`,
      [HELD, KEPT, MEMBER],
    );
    await owner.query(`INSERT INTO organisation_hold (tenant_id, started_at, started_by) VALUES ($1, $2, $3)`, [HELD, KEPT, OPERATOR]);
    await owner.query(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, invited_at, joined_at)
       VALUES ($1, $2, $3, 'owner', 'active', $4::timestamptz, $4::timestamptz)`,
      [HELD, MEMBER, MEMBER_EMAIL, KEPT],
    );
    await owner.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, created_at, updated_at)
       VALUES ($1, $2, 'source', 'imap', 'mail', '{}', 'connected', $3::timestamptz, $3::timestamptz)`,
      [CONNECTION, HELD, KEPT],
    );
    await owner.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [BOX, HELD, CONNECTION]);
    await owner.query(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name, created_at, updated_at)
       VALUES ($1, $2, $3, 'active', 'mail', $4::timestamptz, $4::timestamptz)`,
      [MIGRATION, HELD, BOX, KEPT],
    );
    await owner.query(
      `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, started_at, updated_at, completed_at)
       VALUES ($1, $2, 'email', 'completed', $3::timestamptz, $3::timestamptz, $3::timestamptz)`,
      [HELD, MIGRATION, KEPT],
    );
    await owner.query(
      `INSERT INTO run (tenant_id, mapping_id, kind, status, created_at) VALUES ($1, $2, 'incremental', 'succeeded', $3)`,
      [HELD, MIGRATION, KEPT],
    );
    await owner.query(
      `INSERT INTO invoice (tenant_id, period_start, period_end, status, total, currency, paid_at)
       VALUES ($1, DATE '2026-07-01', DATE '2026-07-31', 'paid', 42.50, 'EUR', $2)`,
      [HELD, KEPT],
    );
    await owner.query(
      `INSERT INTO occupancy_peak (tenant_id, month, peak_paths, peak_at)
       VALUES ($1, date_trunc('month', now() AT TIME ZONE 'UTC')::date, 1, $2)`,
      [HELD, KEPT],
    );
    await owner.query(
      `INSERT INTO app_event (at, level, tenant_id, mapping_id, event, reference) VALUES ($1, 'warn', $2, $3, 'pass_failed', '0143d206')`,
      [KEPT, HELD, MIGRATION],
    );
    // And an erasure, with an invoice it kept and a number it wrote down.
    await owner.query(
      `INSERT INTO invoice (id, tenant_id, billed_to_name, period_start, period_end, status, total, currency, paid_at)
       VALUES ($1, NULL, 'Delta 0143d206', DATE '2026-06-01', DATE '2026-06-30', 'paid', 99.00, 'EUR', $2)`,
      [KEPT_INVOICE, KEPT],
    );
    await owner.query(
      `INSERT INTO erasure_record (tenant_ref, requested_at, window_days, purged_at, retained_invoice_ids, invoice_numbers)
       VALUES ($1, $2::timestamptz, 0, $2::timestamptz, ARRAY[$3::uuid], ARRAY['2026-0143'])`,
      [tenantRef(ERASED), KEPT, KEPT_INVOICE],
    );
  });

  afterAll(async () => {
    await cleanUp();
    await owner.end();
  });

  it('comes from a database that writes it by another clock, in another form', async () => {
    // The control: without this the cases below would pass on the text itself.
    const asTheApi = new Pool({ connectionString: process.env.APP_DATABASE_URL });
    try {
      const { rows } = await asTheApi.query<{ at: string }>('SELECT $1::timestamptz::text AS at', [KEPT]);
      expect(rows[0]!.at).toBe('2026-08-14 15:00:00.123456+05:30');
    } finally {
      await asTheApi.end();
    }
  });

  /** This file's rows out of an answer that carries everybody's. */
  type Pages = Record<string, Array<Record<string, unknown>>>;
  const ours = (lists: Pages, ...is: Array<(row: Record<string, unknown>) => boolean>): Pages =>
    Object.fromEntries(Object.entries(lists).map(([key, rows]) => [key, Array.isArray(rows) ? rows.filter((r) => is.some((f) => f(r))) : rows]));

  it.each<[string, string, string, (body: Pages) => unknown]>([
    ['the organisations', '/api/support/tenants', '/api/support/tenants', (b) => ours(b, (r) => r.tenant_id === HELD)],
    ["an organisation's own page", '/api/support/tenants/{tenantId}', `/api/support/tenants/${HELD}`, (b) => b],
    ["a migration's own page", '/api/support/migrations/{mappingId}', `/api/support/migrations/${MIGRATION}`, (b) => b],
    ['a person found', '/api/support/people', `/api/support/people?q=${encodeURIComponent(MEMBER_EMAIL)}`, (b) => b],
    [
      'what the erasures kept',
      '/api/support/retained-invoices',
      '/api/support/retained-invoices',
      (b) => ours(b, (r) => r.invoice_id === KEPT_INVOICE, (r) => r.tenant_ref === tenantRef(ERASED)),
    ],
  ])('%s: every time in the form the description promises, and ours the instant that was written', async (_page, door, path, own) => {
    const { body, schema } = await read(door, path);
    const told = timesIn(schema, body);
    expect(told.filter(({ value }) => !ISO.test(String(value)))).toEqual([]);

    const promised = timesPromised(schema);
    expect(promised).not.toEqual([]);
    expect(Object.fromEntries(timesIn(schema, own(body)).map(({ at, value }) => [at, value]))).toEqual(
      Object.fromEntries(promised.map((at) => [at, SAID])),
    );
  });

  it('the log, to the microsecond its pages go on from, and the numbers, read this minute', async () => {
    const log = await read('/api/support/log', `/api/support/log?tenantId=${HELD}`);
    expect(timesIn(log.schema, log.body)).toEqual([{ at: '.entries[].at', value: '2026-08-14T09:30:00.123456Z' }]);

    const numbers = await read('/api/support/numbers');
    const told = timesIn(numbers.schema, numbers.body);
    expect(told.map(({ at }) => at)).toContain('.readAt');
    expect(told.filter(({ value }) => !ISO.test(String(value)))).toEqual([]);
    expect(Math.abs(Date.now() - Date.parse((numbers.body as { readAt: string }).readAt))).toBeLessThan(60_000);
  });

  it("the hold an organisation's own members read", async () => {
    const { body, schema } = await read('/api/tenants/{tenantId}/hold', `/api/tenants/${HELD}/hold`, bearer(MEMBER, { tenantId: HELD }));
    expect(timesIn(schema, body)).toEqual([{ at: '.since', value: SAID }]);
  });

  it('the hold on the platform, begun and lifted at its own door', async () => {
    /** The rows' times, as the database says them in UTC, to the millisecond. */
    const kept = async () =>
      (
        await owner.query<{ since: string; until: string | null }>(
          `SELECT to_char(started_at AT TIME ZONE 'UTC', $2) AS since, to_char(ended_at AT TIME ZONE 'UTC', $2) AS until
             FROM platform_pause WHERE started_by = $1`,
          [OPERATOR, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'],
        )
      ).rows[0]!;

    const begun = await request.post('/api/platform-pause').set('Authorization', bearer(OPERATOR)).send({ message: '0143d206' });
    expect(begun.status, JSON.stringify(begun.body)).toBe(201);
    try {
      const { body, schema } = await read('/api/platform-pause');
      expect(timesIn(schema, body)).toEqual([{ at: '.since', value: (await kept()).since }]);
    } finally {
      // The whole platform's, on a database the other files share.
      await request.delete('/api/platform-pause').set('Authorization', bearer(OPERATOR));
    }
    const { body, schema } = await read('/api/platform-pause/history');
    const own = ours(body, (r) => r.startedBy === OPERATOR);
    const { since, until } = await kept();
    expect(timesIn(schema, own)).toEqual([
      { at: '.holds[].startedAt', value: since },
      { at: '.holds[].endedAt', value: until },
    ]);
    expect([since, until].filter((at) => !ISO.test(String(at)))).toEqual([]);
  });
});
