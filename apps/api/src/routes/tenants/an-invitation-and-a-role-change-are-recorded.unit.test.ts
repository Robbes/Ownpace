// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN INVITATION AND A ROLE CHANGE ARE RECORDED (workplan 0137 T4, open
 * question 4).
 *
 * A removal has written `member.removed` since 2026-09-29; an invitation and a
 * role change wrote nothing, so "who let this person in, and as what" had no
 * answer but the member row as it is now. What this holds, against a real
 * database (PGlite, both migration chains, the route as `app_user` so row
 * security is in force):
 *
 * - an invitation writes one `audit_log` row, `member.invited`, with the
 *   caller as actor, the new row's id, the role it offers and the door it
 *   came through, and no address;
 * - a role change writes one row, `member.role_changed`, naming the row, its
 *   subject, the role it had and the role it has, and its status;
 * - an invitation or a change the route refuses records nothing, and neither
 *   does a "change" to the role the row already has;
 * - the act and its record are one transaction: a record that cannot be
 *   written leaves no invitation and no changed role behind.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';

// UUID family 0137a0d1-…, unused elsewhere in the repo.
const TENANT = '0137a0d1-e29b-41d4-a716-446655440001';
const OWNER = { tenantId: TENANT, userId: 'sub-owner-0137', userRole: 'owner' };
const ADMIN = { tenantId: TENANT, userId: 'sub-admin-0137', userRole: 'admin' };
const COLLEAGUE = 'sub-colleague-0137';

let driver: LedgerDriver;
let caller: { tenantId?: string; userId?: string; userRole?: string } = {};

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (!caller.tenantId) return void res.status(401).json({ error: 'Unauthorized' });
      Object.assign(req, caller);
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: memberRoutes, MEMBER_INVITED_ACTION, MEMBER_ROLE_CHANGED_ACTION } = await import('./members.ts');

const app = express();
app.use(express.json());
app.use('/api/tenants/:tenantId/members', memberRoutes);

/** A statement on the database's own superuser: row security does not hold it back. */
async function rows(sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sql, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

async function seeded(userId: string, email: string, role: string): Promise<string> {
  const [row] = await rows(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, joined_at)
     VALUES ($1, $2, $3, $4, 'active', now()) RETURNING id`,
    [TENANT, userId, email, role],
  );
  return row!.id as string;
}

const recorded = (action: string) =>
  rows(`SELECT actor, entity, detail FROM audit_log WHERE tenant_id = $1 AND action = $2 ORDER BY at`, [TENANT, action]);

/** A trigger that refuses one action's record, for the one-transaction cases. */
async function refusingTheRecordOf(action: string, run: () => Promise<void>): Promise<void> {
  await rows(`CREATE FUNCTION refuse_the_record() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'the record is refused'; END $$`);
  await rows(`CREATE TRIGGER refuse_the_record BEFORE INSERT ON audit_log
    FOR EACH ROW WHEN (NEW.action = '${action}') EXECUTE FUNCTION refuse_the_record()`);
  try {
    await run();
  } finally {
    await rows('DROP TRIGGER refuse_the_record ON audit_log');
    await rows('DROP FUNCTION refuse_the_record()');
  }
}

let colleagueId = '';

beforeAll(async () => {
  delete process.env.WEB_URL;
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await rows('INSERT INTO tenant (id, name) VALUES ($1, $2)', [TENANT, 'Acme Families']);
  // 120s for the reason every PGlite fixture here carries it: both migration
  // chains run before the first test, and a loaded runner is slow.
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  caller = OWNER;
  await rows('DELETE FROM audit_log WHERE tenant_id = $1', [TENANT]);
  await rows('DELETE FROM tenant_member WHERE tenant_id = $1', [TENANT]);
  await seeded(OWNER.userId, 'owner@acme.test', 'owner');
  await seeded(ADMIN.userId, 'admin@acme.test', 'admin');
  colleagueId = await seeded(COLLEAGUE, 'colleague@acme.test', 'admin');
});

describe('an invitation is recorded', () => {
  it('in one audit_log row, member.invited, naming the new row and its role, and no address', async () => {
    const res = await request(app).post(`/api/tenants/${TENANT}/members`).send({ email: 'new@acme.test', role: 'admin' });
    expect(res.status, JSON.stringify(res.body)).toBe(201);

    const written = await recorded(MEMBER_INVITED_ACTION);
    expect(written).toEqual([
      { actor: OWNER.userId, entity: 'member', detail: { memberId: res.body.id, role: 'admin', via: 'the Team page' } },
    ]);
    expect(JSON.stringify(written)).not.toContain('@');
  });

  it('records nothing for an invitation the route refuses', async () => {
    // A second invitation for a member, and an admin inviting as owner.
    await request(app).post(`/api/tenants/${TENANT}/members`).send({ email: 'colleague@acme.test', role: 'admin' }).expect(409);
    caller = ADMIN;
    await request(app).post(`/api/tenants/${TENANT}/members`).send({ email: 'new@acme.test', role: 'owner' }).expect(403);
    expect(await recorded(MEMBER_INVITED_ACTION)).toEqual([]);
  });

  it('makes no invitation when the record cannot be written: the two are one transaction', async () => {
    await refusingTheRecordOf(MEMBER_INVITED_ACTION, async () => {
      const res = await request(app).post(`/api/tenants/${TENANT}/members`).send({ email: 'new@acme.test', role: 'admin' });
      expect(res.status).toBe(500);
    });
    expect(await rows(`SELECT 1 FROM tenant_member WHERE tenant_id = $1 AND email = 'new@acme.test'`, [TENANT])).toEqual([]);
  });
});

describe('a role change is recorded', () => {
  it('in one audit_log row, member.role_changed, naming the row, its subject, the roles and its status', async () => {
    await request(app).patch(`/api/tenants/${TENANT}/members/${colleagueId}`).send({ role: 'owner' }).expect(200);

    const written = await recorded(MEMBER_ROLE_CHANGED_ACTION);
    expect(written).toEqual([
      {
        actor: OWNER.userId,
        entity: 'member',
        detail: { memberId: colleagueId, userId: COLLEAGUE, from: 'admin', to: 'owner', status: 'active', via: 'the Team page' },
      },
    ]);
    expect(JSON.stringify(written)).not.toContain('@');
  });

  it('records nothing for a change the route refuses, nor for the role the row already has', async () => {
    caller = ADMIN;
    await request(app).patch(`/api/tenants/${TENANT}/members/${colleagueId}`).send({ role: 'owner' }).expect(403);
    caller = OWNER;
    await request(app).patch(`/api/tenants/${TENANT}/members/${colleagueId}`).send({ role: 'admin' }).expect(200);
    expect(await recorded(MEMBER_ROLE_CHANGED_ACTION)).toEqual([]);
  });

  it('changes no role when the record cannot be written: the two are one transaction', async () => {
    await refusingTheRecordOf(MEMBER_ROLE_CHANGED_ACTION, async () => {
      const res = await request(app).patch(`/api/tenants/${TENANT}/members/${colleagueId}`).send({ role: 'owner' });
      expect(res.status).toBe(500);
    });
    expect(await rows('SELECT role FROM tenant_member WHERE id = $1', [colleagueId])).toEqual([{ role: 'admin' }]);
  });
});
