// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// AN ORGANISATION OF ONE'S OWN THAT HOLDS NOTHING GIVES WAY (the owner,
// 2026-12-24; workplan 0006 §AH, question 11). Runs against Testcontainers
// Postgres (pnpm test:integration), as `app_user`.
//
// Somebody we let in has an organisation of their own from their first
// sign-in, with nobody else in it. Invited by their family, they pressed Join
// and were refused: an account has one organisation, and only an operator
// could end theirs, by hand. The owner: *"let their empty organisation give
// way"* (`apps/api/src/own-organisation-gives-way.ts`).
//
// WHAT ONLY A SERVED REQUEST ON A REAL DATABASE SHOWS:
//
//  - that each thing which makes an organisation stand is SEEN by the question,
//    as `app_user` under row security: a table whose rows the question could
//    not read would count as empty, and its organisation would give way. One
//    case per thing plants a row and expects the refusal;
//  - that an invitation withdrawn at that moment takes nobody out of their own
//    organisation: the leaving and the joining are one transaction;
//  - two presses at the same moment, of which one joins.
//
// UUID Family: 20261224-e29b-41d4-a716-44665544xxxx (subjects are text, not uuids)

process.env.JWT_SECRET = 'test-secret-for-integration-tests';
process.env.WEB_URL = 'https://app.integration.test';

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { sql } from 'drizzle-orm';
import { withSubject } from '@openmig/ledger';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const appUserUrl = (u: string): string => {
  const url = new URL(u);
  url.username = 'app_user';
  url.password = 'app_password';
  return url.toString();
};
process.env.APP_DATABASE_URL = appUserUrl(PG);

import app from '../index.ts';
import { ALREADY_IN_AN_ORGANISATION, IN_ONE_ALREADY } from '../one-organisation.ts';
import { MEMBER_LEFT_OWN_ACTION, VIA_JOINING_ANOTHER, leaveOwnOrganisation, ownOrganisation } from '../own-organisation-gives-way.ts';

const OWN = '20261224-e29b-41d4-a716-446655440001';
const FAMILY = '20261224-e29b-41d4-a716-446655440002';
const CLUB = '20261224-e29b-41d4-a716-446655440003';
const SEEDED = [OWN, FAMILY, CLUB];

/** Every subject and address of this file starts with this, so its cleanup reaches no sibling's rows. */
const MARK = 'givesway-';
const SAM = `${MARK}sam`;
const ADDRESS = `${MARK}sam@example.org`;

/** A token as an issuer signs one, its address verified. */
const signedIn = (sub: string, email: string): string =>
  `Bearer ${jwt.sign({ sub, email, email_verified: true }, process.env.JWT_SECRET!)}`;

describe('an organisation of one’s own that holds nothing gives way', () => {
  let pool: Pool;
  const request = supertest(app);
  const bearer = signedIn(SAM, ADDRESS);

  const cleanUp = async () => {
    // An invoice outlives its organisation (`ON DELETE SET NULL`): first.
    await pool.query(`DELETE FROM invoice WHERE tenant_id = ANY($1::uuid[])`, [SEEDED]);
    await pool.query(`DELETE FROM tenant WHERE id = ANY($1::uuid[])`, [SEEDED]);
  };

  const organisation = async (id: string, name: string, status = 'active') => {
    await pool.query(`INSERT INTO tenant (id, name, status, settings) VALUES ($1, $2, $3, '{}')`, [id, name, status]);
  };

  const member = async (tenantId: string, sub: string, email: string, role = 'owner', status = 'active') => {
    await pool.query(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, joined_at)
       VALUES ($1, $2, $3, $4, $5, now())`,
      [tenantId, sub, email, role, status],
    );
  };

  /** An open invitation, as the Team page writes one. */
  const invited = async (tenantId: string, email: string) => {
    await pool.query(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, origin, invited_at)
       VALUES ($1, $2, $3, 'admin', 'invited', 'invited', now())`,
      [tenantId, `pending:${tenantId}:${email}`, email],
    );
  };

  /** Which organisations hold this subject. */
  const holding = async (sub: string): Promise<string[]> =>
    (
      await pool.query<{ tenant_id: string }>(
        `SELECT tenant_id::text FROM tenant_member WHERE user_id = $1 AND status = 'active' ORDER BY tenant_id`,
        [sub],
      )
    ).rows.map((r) => r.tenant_id);

  const rowsOf = async (tenantId: string): Promise<number> =>
    (await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM tenant_member WHERE tenant_id = $1`, [tenantId])).rows[0]!.n;

  /** The removals an organisation's record holds. */
  const removals = async (tenantId: string) =>
    (
      await pool.query<{ actor: string; entity: string; detail: Record<string, unknown> }>(
        `SELECT actor, entity, detail FROM audit_log WHERE tenant_id = $1 AND action = $2 ORDER BY at`,
        [tenantId, MEMBER_LEFT_OWN_ACTION],
      )
    ).rows;

  const offered = async () => (await request.get('/api/me').set('Authorization', bearer)).body.invitations as Array<Record<string, unknown>>;
  const join = (tenantId: string) => request.post(`/api/invitations/${tenantId}/accept`).set('Authorization', bearer).send({});

  /** Sam in an organisation of their own, invited by the family. */
  const samInTheirOwn = async (role = 'owner', status = 'active') => {
    await organisation(OWN, 'Sam');
    await organisation(FAMILY, 'Familie Jansen');
    await member(OWN, SAM, ADDRESS, role, status);
    await invited(FAMILY, ADDRESS);
  };

  beforeAll(() => {
    pool = new Pool({ connectionString: PG });
  });

  afterAll(async () => {
    await cleanUp();
    await pool.end();
  });

  beforeEach(cleanUp);

  it('takes somebody out of their own and into the one that invited them, says so before the press, and records it', async () => {
    await samInTheirOwn();

    // Before the press: joining this one means leaving their own.
    expect(await offered()).toEqual([expect.objectContaining({ tenantId: FAMILY, joining: 'leavesOwn' })]);

    const joined = await join(FAMILY);
    expect(joined.status).toBe(200);
    expect(joined.body).toEqual({ tenantId: FAMILY, outcome: 'accepted', leftOwn: true });

    expect(await holding(SAM)).toEqual([FAMILY]);
    // Their own stays, with nobody in it: nothing is erased, and the operator's
    // housekeeping finds it by exactly this.
    expect(await rowsOf(OWN)).toBe(0);
    expect((await pool.query(`SELECT status FROM tenant WHERE id = $1`, [OWN])).rows).toEqual([{ status: 'active' }]);
    // Recorded as a removal is, naming the subject and no address.
    const [left, ...more] = await removals(OWN);
    expect(more).toEqual([]);
    expect(left).toEqual({
      actor: SAM,
      entity: 'member',
      detail: { memberId: expect.any(String), userId: SAM, role: 'owner', status: 'active', via: VIA_JOINING_ANOTHER },
    });
    expect(JSON.stringify(left)).not.toContain('@');

    // And the one they joined opens, which a second membership never did.
    const me = await request.get('/api/me').set('Authorization', bearer);
    expect(me.body.tenants).toEqual([expect.objectContaining({ tenantId: FAMILY })]);
    expect((await request.get('/api/connections').set('Authorization', bearer)).status).toBe(200);
  });

  describe('it stands, and Join is refused as before, when', () => {
    const PARTNER = `${MARK}partner@example.org`;
    const STANDS: ReadonlyArray<readonly [string, { role?: string; status?: string; plant?: () => Promise<unknown> }]> = [
      ['somebody else is in it', { plant: () => member(OWN, `${MARK}partner`, PARTNER, 'admin') }],
      ['somebody is invited to it', { plant: () => invited(OWN, PARTNER) }],
      ['they are not an owner of it', { role: 'admin' }],
      ['their membership of it is suspended', { status: 'suspended' }],
      ['it is suspended', { plant: () => pool.query(`UPDATE tenant SET status = 'suspended' WHERE id = $1`, [OWN]) }],
      ['it is closed', { plant: () => pool.query(`UPDATE tenant SET status = 'closed' WHERE id = $1`, [OWN]) }],
      [
        'it holds an account',
        {
          plant: () =>
            pool.query(`INSERT INTO connection (tenant_id, role, kind, display_name) VALUES ($1, 'source', 'imap', 'Old mail')`, [OWN]),
        },
      ],
      ['it holds a person', { plant: () => pool.query(`INSERT INTO person (tenant_id, display_name) VALUES ($1, 'Oma')`, [OWN]) }],
      [
        'it holds an invoice',
        {
          plant: () =>
            pool.query(`INSERT INTO invoice (tenant_id, period_start, period_end) VALUES ($1, '2026-12-01', '2026-12-31')`, [OWN]),
        },
      ],
      [
        'it holds billing details',
        {
          plant: () =>
            pool.query(
              `INSERT INTO billing_party (tenant_id, name, address_line1, postal_code, city, country_code)
               VALUES ($1, 'Sam', 'Straat 1', '1234 AB', 'Stad', 'NL')`,
              [OWN],
            ),
        },
      ],
      [
        'it holds a payment method',
        { plant: () => pool.query(`INSERT INTO payment_method (tenant_id, mollie_id, type) VALUES ($1, 'mdt_givesway', 'directdebit')`, [OWN]) },
      ],
      [
        'a recommendation was given from it',
        {
          plant: () =>
            pool.query(
              `INSERT INTO gift (tenant_id, giver_user_id, code_hash, expires_at) VALUES ($1, $2, 'givesway-code-hash', now() + interval '30 days')`,
              [OWN, SAM],
            ),
        },
      ],
    ];

    it.each(STANDS)('%s', async (_what, { role, status, plant }) => {
      await samInTheirOwn(role, status);
      await plant?.();

      // Nothing says that joining would take them out of it.
      expect(await offered()).toEqual([expect.not.objectContaining({ joining: expect.anything() })]);

      const joined = await join(FAMILY);
      expect(joined.status).toBe(409);
      expect(joined.body).toEqual({ error: ALREADY_IN_AN_ORGANISATION, message: IN_ONE_ALREADY.en, messageNl: IN_ONE_ALREADY.nl });

      // Nothing was written: they are where they were, and so is the invitation.
      expect(await pool.query(`SELECT user_id, status FROM tenant_member WHERE tenant_id = $1 AND user_id = $2`, [OWN, SAM])).toMatchObject({
        rows: [{ user_id: SAM, status: status ?? 'active' }],
      });
      expect((await pool.query(`SELECT status FROM tenant_member WHERE tenant_id = $1`, [FAMILY])).rows).toEqual([{ status: 'invited' }]);
      expect(await removals(OWN)).toEqual([]);
    });
  });

  it('asks an organisation in its own scope and leaves none set behind, and takes out nobody but the one who asks', async () => {
    await samInTheirOwn();
    const asAppUser = new Pool({ connectionString: process.env.APP_DATABASE_URL });
    const scopeNow = async (db: Parameters<Parameters<typeof withSubject>[2]>[0]) =>
      ((await db.execute(sql`SELECT current_setting('app.current_tenant', true) AS scope`)) as unknown as { rows: Array<{ scope: string }> })
        .rows[0]!.scope;
    try {
      const seen = await withSubject(
        asAppUser,
        SAM,
        async (db) => {
          const standing = await ownOrganisation(db, SAM);
          const afterAsking = await scopeNow(db);
          if (standing.state !== 'givesWay') return { state: standing.state };
          // Somebody else's subject on Sam's own row: nothing is deleted.
          const somebodyElse = await leaveOwnOrganisation(db, `${MARK}somebody-else`, standing.own);
          return { state: standing.state, afterAsking, somebodyElse, afterLeaving: await scopeNow(db) };
        },
        { verifiedEmail: ADDRESS },
      );
      expect(seen).toEqual({ state: 'givesWay', afterAsking: '', somebodyElse: false, afterLeaving: '' });
    } finally {
      await asAppUser.end();
    }
    expect(await holding(SAM)).toEqual([OWN]);
    expect(await removals(OWN)).toEqual([]);
  });

  it('takes nobody out of their own for an invitation that is withdrawn at that moment', async () => {
    await samInTheirOwn();

    // The family's owner withdraws the invitation, and has not committed yet
    // when Sam presses Join: Sam's press reads the invitation, leaves their own
    // organisation, and then waits for the row.
    const withdrawing = await pool.connect();
    try {
      await withdrawing.query('BEGIN');
      await withdrawing.query(`DELETE FROM tenant_member WHERE tenant_id = $1 AND status = 'invited'`, [FAMILY]);
      const press = join(FAMILY).then((res) => res);
      const giveUp = Date.now() + 10_000;
      for (let waiting = 0; waiting < 1; ) {
        if (Date.now() > giveUp) throw new Error('the press never waited for the invitation');
        const { rows } = await pool.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM pg_stat_activity WHERE usename = 'app_user' AND wait_event_type = 'Lock'`,
        );
        waiting = rows[0]!.n;
      }
      await withdrawing.query('COMMIT');

      const answer = await press;
      expect(answer.status).toBe(404);
      expect(answer.body.error).toBe('invitation_not_found');
    } finally {
      withdrawing.release();
    }

    // Rolled back with the rest: they are in their own, and nothing records a leaving.
    expect(await holding(SAM)).toEqual([OWN]);
    expect(await removals(OWN)).toEqual([]);
    expect((await request.get('/api/connections').set('Authorization', bearer)).status).toBe(200);
  });

  it('lets one of two through when both are pressed at the same moment, and leaves their own once', async () => {
    await samInTheirOwn();
    await organisation(CLUB, 'De Club');
    await invited(CLUB, ADDRESS);

    // Both invitations are held until both presses wait, so that they really meet.
    const holder = await pool.connect();
    let answers: supertest.Response[];
    try {
      await holder.query('BEGIN');
      await holder.query(`SELECT 1 FROM tenant_member WHERE tenant_id = ANY($1::uuid[]) FOR UPDATE`, [[FAMILY, CLUB, OWN]]);
      const presses = [FAMILY, CLUB].map((id) => join(id).then((res) => res));
      const giveUp = Date.now() + 10_000;
      for (let waiting = 0; waiting < 2; ) {
        if (Date.now() > giveUp) throw new Error(`only ${waiting} of 2 presses are waiting`);
        const { rows } = await pool.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM pg_stat_activity WHERE usename = 'app_user' AND wait_event_type = 'Lock'`,
        );
        waiting = rows[0]!.n;
      }
      await holder.query('COMMIT');
      answers = await Promise.all(presses);
    } finally {
      holder.release();
    }

    expect(answers.map((r) => r.status).sort()).toEqual([200, 409]);
    const now = await holding(SAM);
    expect(now).toHaveLength(1);
    expect(now).not.toContain(OWN);
    expect(await removals(OWN)).toHaveLength(1);
  });
});
