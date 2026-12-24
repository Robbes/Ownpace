// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A HOLD ON ONE ORGANISATION, FROM THE SUPPORT PAGE TO ITS MEMBERS (workplan
 * 0143 T2d), through the real routes, on PGlite as `app_user` with both
 * migration chains.
 *
 * When something is wrong with one tester's data, their migrations have to
 * stand still while everybody else's go on. That took statements by hand on
 * live's database. Now an operator presses it:
 *
 *  - `POST /api/support/tenants/{tenantId}/hold` begins one, with the sentence
 *    the members read, and `DELETE` lifts it. **An appointed operator only**:
 *    anybody else, the organisation's own owner included, and an id that names
 *    nobody get the same 404, and nothing is written. Each leaves an audit row
 *    under the operator, and a refused one leaves none.
 *  - A second while one is open is refused with since when, and the first's
 *    sentence stands. One that is closed has nothing to hold. A lift is allowed
 *    whatever the status, because a hold outlives a close.
 *  - `GET /api/tenants/{tenantId}/hold` serves it to every member of that
 *    organisation, and to nobody else.
 *  - The operator's list and the organisation's own page serve it too.
 *
 * What a hold stops is held where it stops it: the doors
 * (`a-hold-that-holds-every-door`), the tick and a pass
 * (`apps/worker/src/jobs/a-hold-on-one-organisation.integration`).
 *
 * UUID family 0143d201-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { specChecker } from '../__tests__/doors-that-start-work.ts';

const HELD = '0143d201-e29b-41d4-a716-446655440001';
const NEIGHBOUR = '0143d201-e29b-41d4-a716-446655440002';
/** A well-formed id that is not in the database. */
const ABSENT = '0143d201-e29b-41d4-a716-446655440099';

const OPERATOR = 'operator-subject-0143-t2d';
const OWNER = 'owner-of-the-held-organisation';
const SENTENCE = 'We kijken uw agenda na. U hoeft niets te doen; er gaat niets verloren.';
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

let driver: LedgerDriver;
/** The subject `authenticateSubject` pretends to have verified, for the support routes. */
let caller: string | undefined;
/** Whom `authenticate` resolves, for a member's own read. */
let member: { tenantId: string; userId: string; userRole: string };

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  return {
    ...actual,
    authenticateSubject: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      if (caller !== undefined) Object.assign(req, { userId: caller });
      next();
    },
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, member);
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: supportRoutes } = await import('./support.ts');
const { default: tenantRoutes } = await import('./tenants/index.ts');
const { holdAsOperator, liftHoldAsOperator } = await import('../organisation-hold.ts');
const { NotAnAppointedOperator } = await import('../close-account.ts');

const app = express();
app.use(express.json());
app.use('/api/support', supportRoutes);
app.use('/api/tenants', tenantRoutes);

const { satisfies, responseSchema } = specChecker(join(import.meta.dirname, '..', '..', 'docs', 'openapi.yaml'));
const SUPPORT_DOOR = '/api/support/tenants/{tenantId}/hold';
const documented = (spec: string, method: 'get' | 'post' | 'put', status: string, body: unknown) =>
  satisfies(responseSchema({ name: spec, spec, method, path: spec, accepted: 200 }, status).schema, body);

/** One statement as the owner, outside any route: the witness no route can fake. */
async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as T[];
  } finally {
    conn.release();
  }
}

const hold = (tenantId: string, body?: unknown) => {
  const press = request(app).post(`/api/support/tenants/${tenantId}/hold`);
  return body === undefined ? press : press.send(body as object);
};
const lift = (tenantId: string) => request(app).delete(`/api/support/tenants/${tenantId}/hold`);
const seen = (tenantId = HELD) => request(app).get(`/api/tenants/${tenantId}/hold`);

const holds = (tenantId: string) =>
  q<{ message: string | null; started_by: string; ended_by: string | null; open: boolean }>(
    `SELECT message, started_by, ended_by, ended_at IS NULL AS open
       FROM organisation_hold WHERE tenant_id = $1 ORDER BY started_at`,
    [tenantId],
  );
const audit = (tenantId: string) =>
  q<{ actor: string; action: string; entity: string; detail: unknown }>(
    `SELECT actor, action, entity, detail FROM audit_log WHERE tenant_id = $1 ORDER BY at, id`,
    [tenantId],
  );

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await q(`INSERT INTO platform_operator (user_id, email) VALUES ($1, 'operator@example.com')`, [OPERATOR]);
  await q(`INSERT INTO tenant (id, name) VALUES ($1, 'Familie De Boer'), ($2, 'De buren')`, [HELD, NEIGHBOUR]);
  await q(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES ($1, $2, 'eva@example.com', 'owner', 'active')`,
    [HELD, OWNER],
  );
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  caller = OPERATOR;
  member = { tenantId: HELD, userId: OWNER, userRole: 'owner' };
  await q('DELETE FROM organisation_hold');
  await q('DELETE FROM audit_log');
  await q(`UPDATE tenant SET status = 'active'`);
});

describe('the operator holds one organisation', () => {
  it('with a sentence: the members read it, and the operator is on record', async () => {
    const res = await hold(HELD, { message: ` ${SENTENCE} ` });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body).toEqual({ held: true, since: expect.stringMatching(ISO), message: SENTENCE });
    expect(documented(SUPPORT_DOOR, 'post', '201', res.body)).toBe(true);

    expect(await holds(HELD)).toEqual([{ message: SENTENCE, started_by: OPERATOR, ended_by: null, open: true }]);
    expect(await audit(HELD)).toEqual([
      { actor: OPERATOR, action: 'tenant.held', entity: 'tenant', detail: { via: 'operator' } },
    ]);
    // The organisation itself is as it was: a lift has nothing to put back.
    expect(await q(`SELECT status FROM tenant WHERE id = $1`, [HELD])).toEqual([{ status: 'active' }]);
    // What their own page reads is the same hold.
    expect((await seen()).body).toEqual(res.body);
  });

  it('without one, and with none but blanks: a hold all the same, that says it has no sentence', async () => {
    for (const body of [undefined, {}, { message: '   ' }]) {
      await q('DELETE FROM organisation_hold');
      const res = await hold(HELD, body);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      expect(res.body, JSON.stringify(body)).toEqual({ held: true, since: expect.stringMatching(ISO) });
    }
  });

  it('a sentence that is no text is refused, before anything is read or written', async () => {
    for (const message of [7, null, ['x'], { nl: 'x' }]) {
      const res = await hold(HELD, { message });
      expect(res.status, JSON.stringify(message)).toBe(400);
      expect(res.body.error).toBe('invalid_body');
    }
    expect(await holds(HELD)).toEqual([]);
  });

  it('a second while one is open is refused with since when, and the first’s sentence stands', async () => {
    const first = await hold(HELD, { message: SENTENCE });
    const second = await hold(HELD, { message: 'Something else' });
    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({ error: 'already_held', since: first.body.since });
    expect(second.body.message).toMatch(/held already/);
    expect((await seen()).body.message).toBe(SENTENCE);
    expect((await audit(HELD)).map((row) => row.action)).toEqual(['tenant.held']);
  });

  it('a closed organisation, or one being erased, has nothing to hold', async () => {
    for (const [status, says] of [
      ['closed', /It is closed/],
      ['deleting', /erasure has begun/],
      ['suspended', /It is suspended/],
    ] as const) {
      await q(`UPDATE tenant SET status = $2 WHERE id = $1`, [HELD, status]);
      const res = await hold(HELD, { message: SENTENCE });
      expect(res.status, status).toBe(409);
      expect(res.body.error).toBe('not_open');
      expect(res.body.message).toMatch(says);
    }
    expect(await holds(HELD)).toEqual([]);
    expect(await audit(HELD)).toEqual([]);
  });

  it('one organisation and no other', async () => {
    await hold(HELD, { message: SENTENCE });
    member = { tenantId: NEIGHBOUR, userId: 'somebody-beside-it', userRole: 'owner' };
    expect((await seen(NEIGHBOUR)).body).toEqual({ held: false });
  });
});

describe('the operator lifts it', () => {
  it('the row keeps who and when, the members read that there is none, and it can be held again', async () => {
    await hold(HELD, { message: SENTENCE });
    const res = await lift(HELD);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toEqual({ held: false });
    expect(await holds(HELD)).toEqual([{ message: SENTENCE, started_by: OPERATOR, ended_by: OPERATOR, open: false }]);
    expect(await audit(HELD)).toEqual([
      { actor: OPERATOR, action: 'tenant.held', entity: 'tenant', detail: { via: 'operator' } },
      { actor: OPERATOR, action: 'tenant.hold_lifted', entity: 'tenant', detail: { via: 'operator' } },
    ]);
    expect((await seen()).body).toEqual({ held: false });
    expect((await hold(HELD, { message: 'Again' })).status).toBe(201);
  });

  it('with none open it says so, and records nothing', async () => {
    const res = await lift(HELD);
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('hold_not_found');
    expect(await audit(HELD)).toEqual([]);
  });

  it('is allowed of an organisation that was closed while it was held', async () => {
    await hold(HELD, { message: SENTENCE });
    await q(`UPDATE tenant SET status = 'closed' WHERE id = $1`, [HELD]);
    expect((await lift(HELD)).status).toBe(200);
  });
});

describe('anybody else gets the 404 of an organisation that is not there, and nothing is written', () => {
  it('the owner of the organisation, and a subject we do not know, at either door', async () => {
    for (const somebody of [OWNER, 'nobody-we-know']) {
      caller = somebody;
      const res = await hold(HELD, { message: 'mine now' });
      expect(res.status, somebody).toBe(404);
      expect(res.body.error).toBe('organisation_not_found');
    }
    expect(await holds(HELD)).toEqual([]);

    caller = OPERATOR;
    await hold(HELD, { message: SENTENCE });
    for (const somebody of [OWNER, 'nobody-we-know']) {
      caller = somebody;
      const res = await lift(HELD);
      expect(res.status, somebody).toBe(404);
      expect(res.body.error).toBe('organisation_not_found');
    }
    expect((await holds(HELD)).map((row) => row.open)).toEqual([true]);
    expect((await audit(HELD)).map((row) => row.actor)).toEqual([OPERATOR]);
  });

  it('an organisation that does not exist, an id that is none, and nobody signed in', async () => {
    expect((await hold(ABSENT)).status).toBe(404);
    expect((await lift(ABSENT)).status).toBe(404);
    for (const press of [hold('not-a-uuid'), lift('not-a-uuid')]) {
      const res = await press;
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('invalid_path');
    }
    caller = undefined;
    for (const press of [hold(HELD), lift(HELD)]) {
      const res = await press;
      expect(res.status).toBe(401);
      expect(res.body.error).toBe('not_signed_in');
    }
    expect(await q('SELECT 1 FROM organisation_hold')).toEqual([]);
  });

  it('beneath the route, the doors themselves hold and lift nothing for a subject who is no operator', async () => {
    await expect(holdAsOperator(driver, { tenantId: HELD, by: OWNER })).rejects.toBeInstanceOf(NotAnAppointedOperator);
    await holdAsOperator(driver, { tenantId: HELD, by: OPERATOR });
    await expect(liftHoldAsOperator(driver, { tenantId: HELD, by: OWNER })).rejects.toBeInstanceOf(NotAnAppointedOperator);
    expect((await holds(HELD)).map((row) => row.open)).toEqual([true]);
    // An organisation that went between the route's look and the door's own.
    expect(await holdAsOperator(driver, { tenantId: ABSENT, by: OPERATOR })).toEqual({ notOpen: null });
  });
});

describe('what the organisation’s members read', () => {
  it('every one of them, whatever their role, as the spec says it', async () => {
    const open = await seen();
    expect(open.status).toBe(200);
    expect(open.body).toEqual({ held: false });
    expect(documented('/api/tenants/{tenantId}/hold', 'get', '200', open.body)).toBe(true);
    await hold(HELD, { message: SENTENCE });
    for (const userRole of ['owner', 'admin', 'member', 'viewer']) {
      member = { tenantId: HELD, userId: `a-${userRole}`, userRole };
      const res = await seen();
      expect(res.status, userRole).toBe(200);
      expect(res.body, userRole).toEqual({ held: true, since: expect.stringMatching(ISO), message: SENTENCE });
      expect(documented('/api/tenants/{tenantId}/hold', 'get', '200', res.body)).toBe(true);
    }
  });

  it('somebody of another organisation is refused, whose hold it is', async () => {
    await hold(HELD, { message: SENTENCE });
    member = { tenantId: NEIGHBOUR, userId: 'somebody-beside-it', userRole: 'owner' };
    const res = await seen(HELD);
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).not.toContain(SENTENCE);
  });
});

describe('what the operator reads', () => {
  const list = async () =>
    ((await request(app).get('/api/support/tenants')).body.tenants as Array<Record<string, unknown>>).map((row) => [
      row.tenant_id,
      row.held_since,
    ]);
  const page = async () =>
    (await request(app).get(`/api/support/tenants/${HELD}`)).body.tenant as Record<string, unknown>;

  it('the list says which are held, and the organisation’s page since when and what its members read', async () => {
    expect(await list()).toEqual([
      [NEIGHBOUR, null],
      [HELD, null],
    ]);
    expect(await page()).toMatchObject({ held_since: null, hold_message: null });
    const { since } = (await hold(HELD, { message: SENTENCE })).body as { since: string };
    const [[, neighbour], [, held]] = (await list()) as [[string, unknown], [string, string]];
    expect(neighbour).toBeNull();
    expect(new Date(held).toISOString()).toBe(since);
    const shown = await page();
    expect(shown.hold_message).toBe(SENTENCE);
    expect(new Date(String(shown.held_since)).toISOString()).toBe(since);
  });
});
