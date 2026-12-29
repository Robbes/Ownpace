// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN INVITATION THAT SAYS WHO INVITED (workplan 0189 T18, small finding i;
 * managed migration 0081).
 *
 * The page where an invitation is answered named the organisation and the
 * role, and not who invited. The mail did (0156 T3), so somebody who signed
 * in without the mail in front of them was asked to join a name they might
 * not know, with nobody behind it.
 *
 * What this holds, through the real routes and the real statements of
 * `auth.ts`, on PGlite as `app_user` with both chains:
 *
 * - inviting keeps who invited with the open invitation: the address the
 *   inviter signs in with, and the name they gave on the Team page where they
 *   gave one;
 * - the invited person reads it with their invitation, and nobody else's;
 * - *Send again* makes it whoever sent it again, as the mail then says;
 * - an invitation from before this says nothing, and so does one whose
 *   inviter's sign-in carried no address;
 * - it is emptied when the invitation is answered, and when the member who
 *   invited is removed;
 * - the database holds both to a shape, and no name without an address.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';

vi.mock('@openmig/connectors', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/connectors')>();
  return { ...actual, smtpTransport: () => async () => {} };
});

// UUID family 0189d000-…, unused elsewhere in the repo.
const TENANT = '0189d000-e29b-41d4-a716-446655440001';
const OTHER_TENANT = '0189d000-e29b-41d4-a716-446655440002';
const OWNER = { tenantId: TENANT, userId: 'sub-owner-0189', userRole: 'owner', userEmail: 'rob@example.test' };
const ADMIN = { tenantId: TENANT, userId: 'sub-admin-0189', userRole: 'admin', userEmail: 'anna@example.test' };
const INVITED = { sub: 'sub-new-0189', email: 'nieuw@example.test' };

let driver: LedgerDriver;
let caller: Record<string, string | undefined> = {};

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

const { __setChannelForTests } = await import('../../access-notify.ts');
const { __forgetInvitationMailsForTests } = await import('./invitation-mail.ts');
const { __setAuthPoolForTests, pendingInvitations, acceptInvitation, declineInvitation } = await import(
  '../../middleware/auth.ts'
);
const { default: memberRoutes } = await import('./members.ts');

const app = express();
app.use(express.json());
app.use('/api/tenants/:tenantId/members', memberRoutes);

async function rows(sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sql, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

const invite = (email: string) => request(app).post(`/api/tenants/${TENANT}/members`).send({ email, role: 'admin' });

/** What the open invitation to an address keeps of who invited. */
const keptFor = async (email: string) =>
  (
    await rows(
      'SELECT invited_by_email AS email, invited_by_name AS name, status FROM tenant_member WHERE tenant_id = $1 AND email = $2',
      [TENANT, email],
    )
  )[0];

/** The member's own name, as `PUT …/members/me` writes it on the Team page. */
const namesThemselves = (userId: string, name: string | null) =>
  rows('UPDATE tenant_member SET display_name = $3 WHERE tenant_id = $1 AND user_id = $2', [TENANT, userId, name]);

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await rows('INSERT INTO tenant (id, name, settings) VALUES ($1, $2, $3), ($4, $5, $3)', [
    TENANT,
    'Familie Jansen',
    '{}',
    OTHER_TENANT,
    'De Buren',
  ]);
  __setAuthPoolForTests(driver);
}, 120_000);

afterAll(async () => {
  __setAuthPoolForTests(null);
  await driver?.end();
});

let webUrl: string | undefined;

beforeEach(async () => {
  caller = OWNER;
  __forgetInvitationMailsForTests();
  // No mail leaves: what the mail says is `an-invitation-that-is-mailed`'s.
  __setChannelForTests(null);
  webUrl = process.env.WEB_URL;
  process.env.WEB_URL = 'https://app.example.test/';
  await rows('DELETE FROM tenant_member WHERE tenant_id = ANY($1::uuid[])', [[TENANT, OTHER_TENANT]]);
  await rows(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, joined_at)
     VALUES ($1, $2, $3, 'owner', 'active', now()), ($1, $4, $5, 'admin', 'active', now())`,
    [TENANT, OWNER.userId, OWNER.userEmail, ADMIN.userId, ADMIN.userEmail],
  );
});

afterEach(() => {
  __setChannelForTests(null);
  if (webUrl === undefined) delete process.env.WEB_URL;
  else process.env.WEB_URL = webUrl;
});

describe('inviting keeps who invited with the open invitation', () => {
  it('the address the inviter signs in with, where they gave no name', async () => {
    const res = await invite(INVITED.email);

    expect(res.status).toBe(201);
    expect(await keptFor(INVITED.email)).toEqual({ email: 'rob@example.test', name: null, status: 'invited' });
  });

  it('and the name they gave on the Team page, where they gave one', async () => {
    await namesThemselves(OWNER.userId, 'Rob Jansen');

    await invite(INVITED.email);

    expect(await keptFor(INVITED.email)).toEqual({ email: 'rob@example.test', name: 'Rob Jansen', status: 'invited' });
  });

  it('nothing where the inviter’s sign-in carried no address: the mail names nobody then either', async () => {
    await namesThemselves(OWNER.userId, 'Rob Jansen');
    caller = { ...OWNER, userEmail: undefined };

    const res = await invite(INVITED.email);

    expect(res.status).toBe(201);
    expect(await keptFor(INVITED.email)).toEqual({ email: null, name: null, status: 'invited' });
  });
});

describe('the invited person reads who invited, with their invitation', () => {
  it('the address and the name', async () => {
    await namesThemselves(OWNER.userId, 'Rob Jansen');
    await invite(INVITED.email);

    const waiting = await pendingInvitations(INVITED.sub, INVITED.email, true);

    expect(waiting).toHaveLength(1);
    expect(waiting[0]).toMatchObject({
      tenantId: TENANT,
      name: 'Familie Jansen',
      role: 'admin',
      invitedBy: { email: 'rob@example.test', name: 'Rob Jansen' },
    });
  });

  it('the address alone where no name was given, and no empty name beside it', async () => {
    await invite(INVITED.email);

    const [waiting] = await pendingInvitations(INVITED.sub, INVITED.email, true);

    expect(waiting?.invitedBy).toEqual({ email: 'rob@example.test' });
  });

  it('nothing for an invitation from before this was kept', async () => {
    await rows(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, origin, invited_at)
       VALUES ($1, 'pending:0189-old', $2, 'admin', 'invited', 'invited', now())`,
      [TENANT, INVITED.email],
    );

    const [waiting] = await pendingInvitations(INVITED.sub, INVITED.email, true);

    expect(waiting).toBeDefined();
    expect(waiting).not.toHaveProperty('invitedBy');
  });

  it('never somebody else’s invitation, nor its inviter', async () => {
    await namesThemselves(OWNER.userId, 'Rob Jansen');
    await invite('iemand-anders@example.test');

    expect(await pendingInvitations(INVITED.sub, INVITED.email, true)).toEqual([]);
  });
});

describe('Send again makes it whoever sent it again', () => {
  it('another member sends it again: the invitation names them, as the mail then does', async () => {
    const invited = await invite(INVITED.email);
    await namesThemselves(ADMIN.userId, 'Anna');
    caller = ADMIN;

    const again = await request(app).post(`/api/tenants/${TENANT}/members/${invited.body.id as string}/resend`);

    // Mailing is off here, so the answer is `off`; the invitation stands.
    expect(again.status).toBe(200);
    expect(await keptFor(INVITED.email)).toEqual({ email: 'anna@example.test', name: 'Anna', status: 'invited' });
  });

  it('an invitation from before this gets its line when somebody sends it again', async () => {
    const [old] = await rows(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, origin, invited_at)
       VALUES ($1, 'pending:0189-old', $2, 'admin', 'invited', 'invited', now()) RETURNING id`,
      [TENANT, INVITED.email],
    );

    const again = await request(app).post(`/api/tenants/${TENANT}/members/${old!.id as string}/resend`);

    expect(again.status).toBe(200);
    expect(await keptFor(INVITED.email)).toEqual({ email: 'rob@example.test', name: null, status: 'invited' });
  });
});

describe('it lasts as long as the invitation is open', () => {
  it('joining empties it', async () => {
    await namesThemselves(OWNER.userId, 'Rob Jansen');
    await invite(INVITED.email);

    expect(await acceptInvitation(INVITED.sub, INVITED.email, true, TENANT)).toBe('accepted');

    expect(await keptFor(INVITED.email)).toEqual({ email: null, name: null, status: 'active' });
  });

  it('declining empties it', async () => {
    await namesThemselves(OWNER.userId, 'Rob Jansen');
    await invite(INVITED.email);

    expect(await declineInvitation(INVITED.sub, INVITED.email, true, TENANT)).toBe('declined');

    expect(await keptFor(INVITED.email)).toEqual({ email: null, name: null, status: 'declined' });
  });

  it('removing the member who invited empties it on the invitations they made, and on no other', async () => {
    await namesThemselves(ADMIN.userId, 'Anna');
    caller = ADMIN;
    await invite(INVITED.email);
    caller = OWNER;
    await invite('tweede@example.test');
    const [admin] = await rows('SELECT id FROM tenant_member WHERE tenant_id = $1 AND user_id = $2', [TENANT, ADMIN.userId]);

    const removed = await request(app).delete(`/api/tenants/${TENANT}/members/${admin!.id as string}`);

    expect(removed.status).toBe(204);
    // Anna's invitation stands, and names nobody any more.
    expect(await keptFor(INVITED.email)).toEqual({ email: null, name: null, status: 'invited' });
    // The owner's is as it was.
    expect(await keptFor('tweede@example.test')).toEqual({ email: 'rob@example.test', name: null, status: 'invited' });
  });
});

describe('the database holds what is kept to a shape', () => {
  const insert = (email: string | null, name: string | null) =>
    rows(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, origin, invited_at, invited_by_email, invited_by_name)
       VALUES ($1, $2, 'vorm@example.test', 'admin', 'invited', 'invited', now(), $3, $4)`,
      [TENANT, `pending:0189-${Math.random().toString(36).slice(2)}`, email, name],
    );

  it('an address and a name are kept', async () => {
    await expect(insert('rob@example.test', 'Rob Jansen')).resolves.toBeDefined();
  });

  it('no name without an address', async () => {
    await expect(insert(null, 'Rob Jansen')).rejects.toThrow(/tenant_member_invited_by/);
  });

  it.each([
    ['an empty address', ''],
    ['an address with a space around it', ' rob@example.test'],
    ['an address with a line break', 'rob@example.test\nBcc: x@example.test'],
    ['an address longer than an address can be', `${'a'.repeat(250)}@example.test`],
    ['something that is no address', 'rob'],
  ])('%s is refused', async (_what, email) => {
    await expect(insert(email, null)).rejects.toThrow(/tenant_member_invited_by/);
  });

  it.each([
    ['an empty name', ''],
    ['a name with a space at its end', 'Rob '],
    ['a name with a control character', 'Rob\u0007'],
    ['a name longer than 60 characters', 'R'.repeat(61)],
  ])('%s is refused', async (_what, name) => {
    await expect(insert('rob@example.test', name)).rejects.toThrow(/tenant_member_invited_by/);
  });
});
