// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// ONE ORGANISATION PER ACCOUNT (2026-12-23). Runs against Testcontainers
// Postgres (pnpm test:integration), as `app_user`.
//
// `resolveTenant` refuses a subject in two organisations who names neither, and
// nothing in the web app ever names one. So somebody who had an organisation of
// their own and joined a second one was locked out of both: every signed-in
// screen answered 400 `tenant_required`, in English, with *"Name one in the
// x-ownpace-tenant header"*. Two family members who each asked for access were
// enough: one invites the other, who presses Join.
//
// Until the app lets a person choose, a second membership is refused at every
// door that would write one, inside the transaction that would write it:
//
//  - accepting an invitation (`acceptInvitation`): 409, said in both languages,
//    unless the account's own organisation holds nothing and gives way
//    (`an-empty-organisation-gives-way.integration.test.ts`, 2026-12-24);
//  - taking up a granted organisation at the first sign-in
//    (`claimRequestedMembership`): the first one binds, and no second;
//  - granting a request (`POST /api/access-requests/:id/grant`): refused for an
//    address that is in an organisation or invited to one, with no way round it;
//  - a recommendation's code: refused by managed migration 0066's own function
//    already (`already_in`), held here beside the others. It leaves out a row
//    waiting in a closed organisation since 0076, as the grant does.
//
// WHAT ONLY A SERVED REQUEST ON A REAL DATABASE SHOWS is two presses at the
// same moment: each reads "in no organisation yet" unless one waits for the
// other. PGlite has one connection and cannot show it.
//
// UUID Family: 20261223-e29b-41d4-a716-44665544xxxx (subjects are text, not uuids)

process.env.JWT_SECRET = 'test-secret-for-integration-tests';
process.env.ACCESS_REQUEST_MAX_PER_HOUR = '1000';
process.env.WEB_URL = 'https://app.integration.test';

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { GIFT_ALREADY_IN, giftFingerprint, mintGiftCode, readGiftCode } from '@openmig/managed';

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
import { ALREADY_IN_AN_ORGANISATION, IN_MORE_THAN_ONE, IN_ONE_ALREADY } from '../one-organisation.ts';

const OPERATOR = 'oneorg-operator-subject';
const OWN = '20261223-e29b-41d4-a716-446655440001';
const FAMILY = '20261223-e29b-41d4-a716-446655440002';
const CLUB = '20261223-e29b-41d4-a716-446655440003';
const SEEDED = [OWN, FAMILY, CLUB];

/**
 * Every address this file writes starts with this, in lower case, so its
 * cleanup never reaches a sibling file's rows (integration files may run in
 * parallel and share `access_request`).
 */
const MARK = 'oneorg-';

/** A token as an issuer signs one, its address verified. */
const signedIn = (sub: string, email: string): string =>
  `Bearer ${jwt.sign({ sub, email, email_verified: true }, process.env.JWT_SECRET!)}`;

const asOperator = () => signedIn(OPERATOR, 'op@integration.test');

describe('one organisation per account', () => {
  let pool: Pool;
  const request = supertest(app);

  const cleanUp = async () => {
    await pool.query(`DELETE FROM gift WHERE giver_user_id LIKE $1`, [`${MARK}%`]);
    // Every organisation somebody of this file is in, those a grant made
    // included. Requests first: a granted one keeps its organisation from
    // being deleted.
    const { rows } = await pool.query<{ tenant_id: string }>(
      `SELECT DISTINCT tenant_id::text FROM tenant_member WHERE lower(btrim(email)) LIKE $1`,
      [`${MARK}%`],
    );
    await pool.query(`DELETE FROM access_request WHERE lower(btrim(email)) LIKE $1`, [`${MARK}%`]);
    await pool.query(`DELETE FROM tenant WHERE id = ANY($1::uuid[])`, [[...SEEDED, ...rows.map((r) => r.tenant_id)]]);
    await pool.query(`DELETE FROM platform_operator WHERE user_id = $1`, [OPERATOR]);
  };

  const organisation = async (id: string, name: string, status = 'active') => {
    await pool.query(`INSERT INTO tenant (id, name, status, settings) VALUES ($1, $2, $3, '{}')`, [id, name, status]);
  };

  /** Somebody who has joined: their subject on a row that is active, or was. */
  const member = async (tenantId: string, sub: string, email: string, role = 'owner', status = 'active') => {
    await pool.query(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, joined_at)
       VALUES ($1, $2, $3, $4, $5, now())`,
      [tenantId, sub, email, role, status],
    );
  };

  /** An open row nobody holds yet: what a grant writes (`requested`) or the Team page (`invited`). */
  const openRow = async (tenantId: string, email: string, origin: 'requested' | 'invited', invitedAt = 'now()') => {
    await pool.query(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, origin, invited_at)
       VALUES ($1, $2, $3, $4, 'invited', $5, $6::timestamptz)`,
      [
        tenantId,
        `pending:${tenantId}`,
        email,
        origin === 'requested' ? 'owner' : 'admin',
        origin,
        invitedAt === 'now()' ? new Date().toISOString() : invitedAt,
      ],
    );
  };

  /** Which organisations hold this subject, whatever they are called. */
  const holding = async (sub: string): Promise<string[]> =>
    (
      await pool.query<{ tenant_id: string }>(
        `SELECT tenant_id::text FROM tenant_member WHERE user_id = $1 AND status = 'active' ORDER BY tenant_id`,
        [sub],
      )
    ).rows.map((r) => r.tenant_id);

  const waitingIn = async (tenantId: string) =>
    (
      await pool.query<{ user_id: string; status: string }>(
        `SELECT user_id, status FROM tenant_member WHERE tenant_id = $1 AND status = 'invited'`,
        [tenantId],
      )
    ).rows;

  /** A request as the public form makes one, by its id. */
  const askedFor = async (email: string): Promise<string> => {
    const knocked = await request.post('/api/access-requests').send({ email, locale: 'nl' });
    expect(knocked.status).toBe(201);
    const { rows } = await pool.query<{ id: string }>(`SELECT id FROM access_request WHERE email = $1 AND state = 'open'`, [email]);
    expect(rows, 'the request is gone: a sibling file emptied access_request').toHaveLength(1);
    return rows[0]!.id;
  };

  const grant = (id: string, body: Record<string, unknown> = {}) =>
    request.post(`/api/access-requests/${id}/grant`).set('Authorization', asOperator()).send(body);

  /** The organisations a grant made for this address, by their ids. */
  const madeFor = async (email: string): Promise<string[]> => {
    const { rows } = await pool.query<{ tenant_id: string }>(
      `SELECT DISTINCT tenant_id::text FROM tenant_member WHERE lower(btrim(email)) = lower($1) AND origin = 'requested'`,
      [email],
    );
    return rows.map((r) => r.tenant_id);
  };

  /**
   * Two presses that really overlap. The rows both need are held here until
   * both are waiting: two requests merely sent together may run one by one,
   * and then neither meets the other.
   */
  const pressedTogether = async (hold: { sql: string; params: unknown[] }, presses: Array<() => supertest.Test>) => {
    const holder = await pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query(hold.sql, hold.params);
      const answers = presses.map((press) => press().then((res) => res));
      const giveUp = Date.now() + 10_000;
      for (let waiting = 0; waiting < presses.length; ) {
        if (Date.now() > giveUp) throw new Error(`only ${waiting} of ${presses.length} presses are waiting`);
        const { rows } = await pool.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM pg_stat_activity WHERE usename = 'app_user' AND wait_event_type = 'Lock'`,
        );
        waiting = rows[0]!.n;
      }
      await holder.query('COMMIT');
      return await Promise.all(answers);
    } finally {
      holder.release();
    }
  };

  beforeAll(() => {
    pool = new Pool({ connectionString: PG });
  });

  afterAll(async () => {
    await cleanUp();
    await pool.end();
  });

  beforeEach(async () => {
    await cleanUp();
    await pool.query(`INSERT INTO platform_operator (user_id, email) VALUES ($1, 'op@integration.test')`, [OPERATOR]);
  });

  describe('accepting an invitation', () => {
    it('refuses somebody who is in an organisation already, in both languages, and writes nothing', async () => {
      const address = `${MARK}sam@example.org`;
      const bearer = signedIn(`${MARK}sam`, address);
      await organisation(OWN, 'Sam');
      await organisation(FAMILY, 'Familie Jansen');
      await member(OWN, `${MARK}sam`, address);
      // Somebody else is in their own, so it does not give way (2026-12-24,
      // `an-empty-organisation-gives-way.integration.test.ts`).
      await member(OWN, `${MARK}partner`, `${MARK}partner@example.org`, 'admin');
      await openRow(FAMILY, address, 'invited');

      // Offered, as before: the person may still decline it, or put it off.
      const me = await request.get('/api/me').set('Authorization', bearer);
      expect(me.body.invitations).toEqual([expect.objectContaining({ tenantId: FAMILY })]);

      const joined = await request.post(`/api/invitations/${FAMILY}/accept`).set('Authorization', bearer).send({});
      expect(joined.status).toBe(409);
      expect(joined.body).toEqual({
        error: ALREADY_IN_AN_ORGANISATION,
        message: IN_ONE_ALREADY.en,
        messageNl: IN_ONE_ALREADY.nl,
      });

      expect(await holding(`${MARK}sam`)).toEqual([OWN]);
      expect(await waitingIn(FAMILY)).toEqual([{ user_id: `pending:${FAMILY}`, status: 'invited' }]);
      // And their own organisation still opens, which is what a second
      // membership took away.
      const screen = await request.get('/api/connections').set('Authorization', bearer);
      expect(screen.status).toBe(200);
      // Declining is not joining, and stays open to them.
      const declined = await request.post(`/api/invitations/${FAMILY}/decline`).set('Authorization', bearer).send({});
      expect(declined.status).toBe(200);
    });

    it('counts a membership that is suspended: one UPDATE makes it active again, and then there are two', async () => {
      const address = `${MARK}sus@example.org`;
      const bearer = signedIn(`${MARK}sus`, address);
      await organisation(OWN, 'Sus');
      await organisation(FAMILY, 'Familie Jansen');
      await member(OWN, `${MARK}sus`, address, 'owner', 'suspended');
      await openRow(FAMILY, address, 'invited');

      const joined = await request.post(`/api/invitations/${FAMILY}/accept`).set('Authorization', bearer).send({});
      expect(joined.status).toBe(409);
      expect(joined.body.error).toBe(ALREADY_IN_AN_ORGANISATION);
      expect(await holding(`${MARK}sus`)).toEqual([]);
      expect(await waitingIn(FAMILY)).toHaveLength(1);
    });

    it('answers 404 for an invitation that is not there, whoever asks', async () => {
      const address = `${MARK}lone@example.org`;
      await organisation(OWN, 'Lone');
      await member(OWN, `${MARK}lone`, address);
      const nowhere = await request
        .post(`/api/invitations/${CLUB}/accept`)
        .set('Authorization', signedIn(`${MARK}lone`, address))
        .send({});
      expect(nowhere.status).toBe(404);
      expect(nowhere.body.error).toBe('invitation_not_found');
    });

    it('lets one through when two are accepted at the same moment', async () => {
      const address = `${MARK}kim@example.org`;
      const bearer = signedIn(`${MARK}kim`, address);
      await organisation(FAMILY, 'Familie Jansen');
      await organisation(CLUB, 'De Club');
      await openRow(FAMILY, address, 'invited');
      await openRow(CLUB, address, 'invited');

      const both = await pressedTogether(
        { sql: 'SELECT 1 FROM tenant_member WHERE tenant_id = ANY($1::uuid[]) FOR UPDATE', params: [[FAMILY, CLUB]] },
        [FAMILY, CLUB].map((id) => () => request.post(`/api/invitations/${id}/accept`).set('Authorization', bearer).send({})),
      );
      expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await holding(`${MARK}kim`)).toHaveLength(1);
    });
  });

  describe('taking up a granted organisation at sign-in', () => {
    it('leaves it waiting for somebody who is in one already', async () => {
      const address = `${MARK}pat@example.org`;
      const bearer = signedIn(`${MARK}pat`, address);
      await organisation(FAMILY, 'Familie Jansen');
      await organisation(OWN, 'Pat');
      // In the family's under the address they had then; granted one of their
      // own under the address the provider verifies now.
      await member(FAMILY, `${MARK}pat`, `${MARK}pat-before@example.org`, 'admin');
      await openRow(OWN, address, 'requested');

      const me = await request.get('/api/me').set('Authorization', bearer);
      expect(me.status).toBe(200);
      expect(me.body.tenants).toEqual([{ tenantId: FAMILY, role: 'admin' }]);
      expect(me.body.tenantId).toBe(FAMILY);
      expect(await holding(`${MARK}pat`)).toEqual([FAMILY]);
      expect(await waitingIn(OWN)).toHaveLength(1);
    });

    it('takes up the first of two, and never both', async () => {
      const address = `${MARK}toos@example.org`;
      await organisation(OWN, 'Eerste');
      await organisation(CLUB, 'Tweede');
      await openRow(CLUB, address, 'requested', '2026-12-02T09:00:00Z');
      await openRow(OWN, address, 'requested', '2026-12-01T09:00:00Z');

      const bearer = signedIn(`${MARK}toos`, address);
      for (const visit of ['the first sign-in', 'the next one']) {
        const me = await request.get('/api/me').set('Authorization', bearer);
        expect(me.body.tenants, visit).toEqual([{ tenantId: OWN, role: 'owner' }]);
      }
      expect(await waitingIn(CLUB)).toHaveLength(1);
    });
  });

  describe('granting a request', () => {
    it('refuses an address that is a member anywhere, names where, and has no way round it', async () => {
      const address = `${MARK}ed@example.org`;
      await organisation(FAMILY, 'Familie Jansen');
      // A member and not an owner: only an owner was asked about before.
      await member(FAMILY, `${MARK}ed`, address, 'admin');
      const id = await askedFor(address);

      for (const body of [{}, { alsoCreateSecondOrganisation: true }]) {
        const res = await grant(id, body);
        expect(res.status, JSON.stringify(body)).toBe(409);
        expect(res.body.error).toBe(ALREADY_IN_AN_ORGANISATION);
        expect(res.body.organisations).toEqual(['Familie Jansen']);
        expect(res.body.message).toContain('Familie Jansen');
        expect(res.body).not.toHaveProperty('confirmWith');
      }
      expect(await madeFor(address)).toEqual([]);
      const { rows } = await pool.query(`SELECT state, tenant_id FROM access_request WHERE id = $1`, [id]);
      expect(rows).toEqual([{ state: 'open', tenant_id: null }]);
    });

    it('refuses an address with an invitation still open, and not one invited to a closed organisation', async () => {
      const address = `${MARK}fien@example.org`;
      await organisation(FAMILY, 'Familie Jansen');
      await openRow(FAMILY, ` ${MARK}Fien@Example.org `, 'invited');
      const id = await askedFor(address);

      const waiting = await grant(id);
      expect(waiting.status).toBe(409);
      expect(waiting.body.organisations).toEqual(['Familie Jansen']);

      // A closed organisation takes nobody in (0139 T7 (b)), so its open row
      // must not keep the person out of one of their own.
      await pool.query(`UPDATE tenant SET status = 'closed' WHERE id = $1`, [FAMILY]);
      const after = await grant(id);
      expect(after.status).toBe(201);
      expect(await madeFor(address)).toEqual([after.body.tenantId]);
    });

    it('makes one organisation when Grant is pressed twice at the same moment', async () => {
      const address = `${MARK}twice@example.org`;
      const id = await askedFor(address);
      const both = await pressedTogether(
        { sql: 'SELECT 1 FROM access_request WHERE id = $1 FOR UPDATE', params: [id] },
        [() => grant(id), () => grant(id)],
      );
      expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(both.find((r) => r.status === 409)!.body.error).toBe('already_decided');
      expect(await madeFor(address)).toHaveLength(1);
    });
  });

  it("refuses a recommendation's code for an address that is in one, and keeps the code", async () => {
    const giver = `${MARK}giver`;
    await organisation(CLUB, 'De Club');
    await member(CLUB, giver, `${MARK}giver@example.org`);
    const address = `${MARK}ria@example.org`;
    await organisation(FAMILY, 'Familie Jansen');
    await member(FAMILY, `${MARK}ria`, address, 'admin');
    const code = mintGiftCode();
    await pool.query(
      `INSERT INTO gift (tenant_id, giver_user_id, code_hash, locale, expires_at)
       VALUES ($1, $2, $3, 'nl', now() + interval '1 year')`,
      [CLUB, giver, giftFingerprint(readGiftCode(code)!)],
    );

    const used = await request.post('/api/gifts/redeem').send({ code, email: address, locale: 'nl' });
    expect(used.status).toBe(409);
    expect(used.body).toMatchObject({ error: 'already_in', messageNl: GIFT_ALREADY_IN.nl });
    expect(await madeFor(address)).toEqual([]);
    const { rows } = await pool.query(`SELECT redeemed_at FROM gift WHERE giver_user_id = $1`, [giver]);
    expect(rows).toEqual([{ redeemed_at: null }]);
  });

  it("lets a recommendation's code in for somebody whose organisation was closed before they came, and their sign-in takes them there", async () => {
    const giver = `${MARK}giver`;
    await organisation(CLUB, 'De Club');
    await member(CLUB, giver, `${MARK}giver@example.org`);
    const address = `${MARK}vera@example.org`;
    // Granted, and closed before her first sign-in, which takes nobody in there.
    await organisation(OWN, 'Vera', 'closed');
    await openRow(OWN, address, 'requested', '2026-12-01T10:00:00Z');
    const code = mintGiftCode();
    await pool.query(
      `INSERT INTO gift (tenant_id, giver_user_id, code_hash, locale, expires_at)
       VALUES ($1, $2, $3, 'nl', now() + interval '1 year')`,
      [CLUB, giver, giftFingerprint(readGiftCode(code)!)],
    );

    const used = await request.post('/api/gifts/redeem').send({ code, email: address, locale: 'nl' });
    expect(used.status, JSON.stringify(used.body)).toBe(201);
    const fresh = (await madeFor(address)).filter((id) => id !== OWN);
    expect(fresh).toHaveLength(1);

    // The sign-in passes the closed one by, though its row waits longer.
    const me = await request.get('/api/me').set('Authorization', signedIn(`${MARK}vera`, address));
    expect(me.status).toBe(200);
    expect(await holding(`${MARK}vera`)).toEqual(fresh);
    expect(await waitingIn(OWN)).toEqual([{ user_id: `pending:${OWN}`, status: 'invited' }]);
  });

  it('tells somebody who has two already what is so and what to do, in both languages', async () => {
    const address = `${MARK}both@example.org`;
    const sub = `${MARK}both`;
    await organisation(OWN, 'Eigen');
    await organisation(FAMILY, 'Familie Jansen');
    await member(OWN, sub, address);
    await member(FAMILY, sub, address, 'admin');

    const res = await request.get('/api/connections').set('Authorization', signedIn(sub, address));
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      error: 'tenant_required',
      message: IN_MORE_THAN_ONE.en,
      messageNl: IN_MORE_THAN_ONE.nl,
    });
    // The choices stay beside the sentence, for a program that names one.
    expect(res.body.tenants).toHaveLength(2);
    // A header is a program's answer, and not one a person can give.
    expect(res.body.message).not.toMatch(/header|x-ownpace/i);
  });
});
