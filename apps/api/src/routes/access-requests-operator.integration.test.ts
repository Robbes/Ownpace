// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// Answering the door, served (workplan 0093 T6). Runs against Testcontainers
// Postgres (pnpm test:integration).
//
// The RLS unit tests either side of this prove the policies:
// `operator-under-rls.unit.test.ts` that only an operator can see or decide a
// request, `claim-invitation-under-rls.unit.test.ts` that an invitation binds
// only to the verified address it was sent to. What only a SERVED request can
// show is that the three writes granting performs — a tenant, an owner
// invitation, and the request marked granted — actually happen together on a
// pooled `app_user` connection, and that the person then gets in.
//
// The last case is the one worth the file. It signs in as somebody who has
// never been seen before and, on that first request, ends up owning the
// organisation that was provisioned for them. Every step of that is a policy
// doing what it was written to do, and none of it is covered by any of the
// pieces on their own.
//
// UUID Family: 5f6f0000-e29b-41d4-a716-44665544xxxx (subjects are text, not uuids)

process.env.JWT_SECRET = 'test-secret-for-integration-tests';
process.env.ACCESS_REQUEST_MAX_PER_HOUR = '1000';
// The address a grant email names as the place to sign in (workplan 0095). Set
// here because a real deployment always has one — `managed.yml` requires it —
// and the case where it is MISSING has its own test below rather than being the
// silent default every other case runs under.
process.env.WEB_URL = 'https://app.integration.test';

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import { ORGANISATION_NAME_DOT_SAID, ORGANISATION_NAME_REFUSED_SAID } from '@openmig/shared';
import jwt from 'jsonwebtoken';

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

const OPERATOR = 'op-subject-t6';
const OUTSIDER = 'outsider-subject-t6';

/**
 * Every row this file creates carries this prefix, and every cleanup is scoped
 * to it.
 *
 * `access_request` is shared with `access-requests.integration.test.ts` and
 * `access-requests-rate-limit.integration.test.ts`, and integration files run
 * in PARALLEL — only the `ui` project sets `fileParallelism: false`. A blanket
 * `DELETE FROM access_request` in a `beforeEach` therefore deletes whatever a
 * sibling is midway through asserting on. The rate-limit file established the
 * convention (`WHERE email LIKE 'flood-%'`); this follows it.
 */
const MARK = 't6';
const ASKER_EMAIL = `${MARK}-asked@example.test`;

/** A token shaped the way ADR-0042 says an issuer's is. */
function token(sub: string, extra: Record<string, unknown> = {}): string {
  return jwt.sign({ sub, email: `${sub}@integration.test`, ...extra }, process.env.JWT_SECRET!);
}

describe('the operator half of /api/access-requests', () => {
  let pool: Pool;
  const request = supertest(app);

  /** Tenants this file provisioned, so they can be cleaned up by identity. */
  const provisioned: string[] = [];

  /**
   * ORDER MATTERS, and the reason is a real contradiction in the schema.
   *
   * `access_request.tenant_id` is `ON DELETE SET NULL`, and the row also has
   * `CHECK ((state = 'granted') = (tenant_id IS NOT NULL))`. Deleting a tenant a
   * granted request points at therefore tries to null the column and violates
   * the check — the delete fails with
   * `access_request_granted_tenant_check`, which is what this file hit in CI.
   *
   * Requests first, then the tenants they named. Migration 0007 makes the
   * schema say what is actually true (`ON DELETE RESTRICT`), so from now on the
   * refusal names the tenant rather than a constraint on another table — but
   * this order is what a caller has to do either way.
   */
  const cleanUp = async () => {
    await pool.query(`DELETE FROM access_request WHERE email LIKE $1`, [`${MARK}-%`]);
    if (provisioned.length > 0) {
      await pool.query(`DELETE FROM tenant WHERE id = ANY($1::uuid[])`, [provisioned]);
      provisioned.length = 0;
    }
    await pool.query(`DELETE FROM platform_operator WHERE user_id = ANY($1::text[])`, [
      [OPERATOR, OUTSIDER],
    ]);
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
    await pool.query(
      `INSERT INTO platform_operator (user_id, email) VALUES ($1, 'op@integration.test')`,
      [OPERATOR],
    );
  });

  /**
   * Knock, the way the public form does — unauthenticated.
   *
   * The id comes back from the OWNER connection rather than from the operator
   * list: a fixture that reads through the route under test cannot tell a
   * broken fixture from a broken route.
   */
  const knock = async (email = ASKER_EMAIL, note = 'two mailboxes off Google') => {
    const res = await request.post('/api/access-requests').send({ email, note, locale: 'nl' });
    expect(res.status).toBe(201);
    const { rows } = await pool.query<{ id: string }>(
      `SELECT id FROM access_request WHERE email = $1`,
      [email],
    );
    return rows[0]!;
  };

  /** Only the rows this file wrote — siblings are writing to the same table. */
  const mine = (requests: Array<{ email: string }>) =>
    requests.filter((r) => r.email.startsWith(`${MARK}-`));

  it('shows an operator the queue', async () => {
    await knock();
    const res = await request
      .get('/api/access-requests')
      .set('Authorization', `Bearer ${token(OPERATOR)}`);

    expect(res.status).toBe(200);
    expect(mine(res.body.requests)).toHaveLength(1);
    expect(mine(res.body.requests)[0]).toMatchObject({
      email: ASKER_EMAIL,
      state: 'open',
      locale: 'nl',
    });
  });

  it('shows a NON-operator an empty queue, not an error', async () => {
    await knock();
    const res = await request
      .get('/api/access-requests')
      .set('Authorization', `Bearer ${token(OUTSIDER)}`);

    // 200 with nothing, because to the database there is nothing: the row is
    // invisible rather than forbidden, and saying "forbidden" would confirm
    // that a queue exists to somebody who may not know.
    //
    // The one assertion here that is deliberately ABSOLUTE rather than scoped
    // to this file: a non-operator sees no request at all, including every row
    // a sibling test file wrote.
    expect(res.status).toBe(200);
    expect(res.body.requests).toEqual([]);
  });

  it('is authenticated, and needs no tenant', async () => {
    // An operator has no membership anywhere — that is the normal case — so a
    // route behind `authenticate` would refuse them. This one must not.
    expect((await request.get('/api/access-requests')).status).toBe(401);
    const res = await request
      .get('/api/access-requests')
      .set('Authorization', `Bearer ${token(OPERATOR)}`);
    expect(res.status).toBe(200);
  });

  it('grants: one organisation, one owner invitation, one settled request', async () => {
    const asked = await knock();

    const res = await request
      .post(`/api/access-requests/${asked.id}/grant`)
      .set('Authorization', `Bearer ${token(OPERATOR)}`)
      .send({ organisationName: 'De Vries' });

    expect(res.status).toBe(201);
    provisioned.push(res.body.tenantId);
    expect(res.body).toMatchObject({ name: 'De Vries', email: ASKER_EMAIL });
    // No SMTP is configured in this suite, so nobody was told — and the
    // operator is told THAT, because it means the manual step is theirs.
    expect(res.body.notified).toBe('off');

    const { rows: tenants } = await pool.query<{ name: string }>(
      `SELECT name FROM tenant WHERE id = $1`,
      [res.body.tenantId],
    );
    expect(tenants[0]?.name).toBe('De Vries');

    const { rows: members } = await pool.query<{ status: string; role: string; user_id: string }>(
      `SELECT status, role, user_id FROM tenant_member WHERE tenant_id = $1`,
      [res.body.tenantId],
    );
    expect(members).toHaveLength(1);
    // An INVITATION, not a member: the person has no subject until they sign in.
    expect(members[0]).toMatchObject({ status: 'invited', role: 'owner' });
    expect(members[0]?.user_id).toMatch(/^pending:/);

    const { rows: settled } = await pool.query<{ state: string; tenant_id: string; decided_by: string }>(
      `SELECT state, tenant_id, decided_by FROM access_request WHERE id = $1`,
      [asked.id],
    );
    expect(settled[0]).toMatchObject({
      state: 'granted',
      tenant_id: res.body.tenantId,
      decided_by: OPERATOR,
    });
  });

  it('refuses a name the operator types that cannot be one, and decides nothing', async () => {
    const asked = await knock();

    const res = await request
      .post(`/api/access-requests/${asked.id}/grant`)
      .set('Authorization', `Bearer ${token(OPERATOR)}`)
      .send({ organisationName: 'De Vries, see www.devries.example' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'organisation_name_refused',
      message: ORGANISATION_NAME_REFUSED_SAID.en,
      messageNl: ORGANISATION_NAME_REFUSED_SAID.nl,
    });
    // Still open, and no organisation was made for it.
    const { rows: settled } = await pool.query<{ state: string; tenant_id: string | null }>(
      `SELECT state, tenant_id FROM access_request WHERE id = $1`,
      [asked.id],
    );
    expect(settled).toEqual([{ state: 'open', tenant_id: null }]);
    const { rows: made } = await pool.query(`SELECT 1 FROM tenant WHERE name LIKE 'De Vries, see%'`);
    expect(made).toHaveLength(0);
  });

  // SOMEBODY WHO ASKED WITH AN ADDRESS ALONE (2026-12-26). `knock` asks as the
  // owner's testers did: an address and a note, no name and no organisation.
  // The operator's card held that address in its name box and sent it back as
  // the name, and from 2026-12-25 a typed name may not be an address: the
  // owner could let none of them in, the morning after that went live.
  const named = async (tenantId: string) =>
    (await pool.query<{ name: string }>(`SELECT name FROM tenant WHERE id = $1`, [tenantId])).rows[0]?.name;
  const stateOf = async (id: string) =>
    (await pool.query<{ state: string; tenant_id: string | null }>(`SELECT state, tenant_id FROM access_request WHERE id = $1`, [id])).rows[0];
  const grant = (id: string, body: Record<string, unknown>) =>
    request.post(`/api/access-requests/${id}/grant`).set('Authorization', `Bearer ${token(OPERATOR)}`).send(body);

  it('lets in somebody who asked with an address alone, the box left empty: called after their address', async () => {
    const asked = await knock();
    const res = await grant(asked.id, {});
    expect(res.status).toBe(201);
    provisioned.push(res.body.tenantId);
    expect(res.body).toMatchObject({ name: ASKER_EMAIL, email: ASKER_EMAIL });
    expect(await named(res.body.tenantId)).toBe(ASKER_EMAIL);
    expect(await stateOf(asked.id)).toEqual({ state: 'granted', tenant_id: res.body.tenantId });
  });

  it('takes their own address, sent back as the name, as a box left empty: the card of before sent it', async () => {
    const asked = await knock();
    const res = await grant(asked.id, { organisationName: `  ${ASKER_EMAIL} ` });
    expect(res.status).toBe(201);
    provisioned.push(res.body.tenantId);
    expect(res.body).toMatchObject({ name: ASKER_EMAIL, email: ASKER_EMAIL });
    expect(await named(res.body.tenantId)).toBe(ASKER_EMAIL);
    expect(await stateOf(asked.id)).toEqual({ state: 'granted', tenant_id: res.body.tenantId });
  });

  it.each([
    ['another address', `${MARK}-somebody-else@example.test`],
    ['their own address in other letters', ASKER_EMAIL.toUpperCase()],
    ['their own address with a word beside it', `Familie ${ASKER_EMAIL}`],
  ])('still refuses %s typed as the name, and decides nothing', async (_what, typed) => {
    const asked = await knock();
    const res = await grant(asked.id, { organisationName: typed });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'organisation_name_refused',
      message: ORGANISATION_NAME_REFUSED_SAID.en,
      messageNl: ORGANISATION_NAME_REFUSED_SAID.nl,
    });
    expect(await stateOf(asked.id)).toEqual({ state: 'open', tenant_id: null });
    // And the same request is let in at once with a name that can be one, stored as the rule folds it.
    const again = await grant(asked.id, { organisationName: 'Familie  de   Vries' });
    expect(again.status).toBe(201);
    provisioned.push(again.body.tenantId);
    expect(again.body.name).toBe('Familie de Vries');
    expect(await named(again.body.tenantId)).toBe('Familie de Vries');
  });

  it.each([
    ['organisation', 'www.devries.example'],
    ['organisation', `${MARK}-kantoor@example.test`],
    ['name', 'devries.example'],
  ])('takes a request’s own %s from before the rule, sent back as the name: %s', async (column, word) => {
    // A request that was stored before 2026-12-25, when nothing held these words to a shape.
    const asked = await knock();
    await pool.query(`UPDATE access_request SET ${column === 'organisation' ? 'organisation' : 'name'} = $2 WHERE id = $1`, [asked.id, word]);
    const res = await grant(asked.id, { organisationName: word });
    expect(res.status).toBe(201);
    provisioned.push(res.body.tenantId);
    // Named as with the box left empty, which is that word: nothing stored is refused or rewritten.
    expect(await named(res.body.tenantId)).toBe(word);
  });

  // A DOT ALONE (2026-12-27): the operator who types *Fam.de Vries* is told
  // what was read and what to do, and the request waits as it did.
  it('tells the operator what to do about a dot between two words, decides nothing, and takes the name with its space', async () => {
    const asked = await knock();
    const res = await grant(asked.id, { organisationName: 'Fam.de Vries' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: 'organisation_name_refused',
      message: ORGANISATION_NAME_DOT_SAID.en,
      messageNl: ORGANISATION_NAME_DOT_SAID.nl,
    });
    expect(await stateOf(asked.id)).toEqual({ state: 'open', tenant_id: null });

    const again = await grant(asked.id, { organisationName: 'Fam. de Vries' });
    expect(again.status).toBe(201);
    provisioned.push(again.body.tenantId);
    expect(await named(again.body.tenantId)).toBe('Fam. de Vries');
  });

  it('a name that can be one is taken as typed, whatever the request says itself', async () => {
    const asked = await knock();
    await pool.query(`UPDATE access_request SET organisation = 'www.devries.example', name = 'Jo de Vries' WHERE id = $1`, [asked.id]);
    const res = await grant(asked.id, { organisationName: 'Jo de Vries' });
    expect(res.status).toBe(201);
    provisioned.push(res.body.tenantId);
    expect(await named(res.body.tenantId)).toBe('Jo de Vries');
  });

  it('still grants when WEB_URL is missing, and says nobody was told', async () => {
    // The first version of this threw, which turned a missing variable into a
    // 500 on a grant whose transaction had ALREADY COMMITTED: the organisation
    // existed and the operator was told it had failed. Granting is the thing
    // that matters; the email is the courtesy, and a courtesy must not be able
    // to fail the thing.
    const asked = await knock(`${MARK}-nowhere@example.test`);
    const saved = process.env.WEB_URL;
    delete process.env.WEB_URL;
    try {
      const res = await request
        .post(`/api/access-requests/${asked.id}/grant`)
        .set('Authorization', `Bearer ${token(OPERATOR)}`)
        .send({});

      expect(res.status).toBe(201);
      provisioned.push(res.body.tenantId);
      expect(res.body.notified).toBe('off');

      // And the organisation is real, not half-made.
      const { rows } = await pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM tenant_member WHERE tenant_id = $1`,
        [res.body.tenantId],
      );
      expect(rows[0]?.n).toBe(1);
    } finally {
      if (saved === undefined) delete process.env.WEB_URL;
      else process.env.WEB_URL = saved;
    }
  });

  it('REFUSES a non-operator the grant, and provisions nothing', async () => {
    const asked = await knock();

    const res = await request
      .post(`/api/access-requests/${asked.id}/grant`)
      .set('Authorization', `Bearer ${token(OUTSIDER)}`)
      .send({});

    // 404, not 403: invisible and absent are the same answer, so an outsider
    // cannot use this route to discover that an id exists.
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'access_request_not_found', message: 'No such access request.' });

    // "Provisions nothing" asked of THIS request rather than of the tenant
    // table's size — a count either side of the call is only a delta if no
    // sibling file created a tenant in between, and integration files run in
    // parallel. Still open and pointing at nothing is the property.
    const { rows } = await pool.query<{ state: string; tenant_id: string | null }>(
      `SELECT state, tenant_id FROM access_request WHERE id = $1`,
      [asked.id],
    );
    expect(rows[0]).toMatchObject({ state: 'open', tenant_id: null });
  });

  it('refuses to decide the same request twice', async () => {
    const asked = await knock();
    const first = await request
      .post(`/api/access-requests/${asked.id}/grant`)
      .set('Authorization', `Bearer ${token(OPERATOR)}`)
      .send({});
    expect(first.status).toBe(201);
    provisioned.push(first.body.tenantId);

    const again = await request
      .post(`/api/access-requests/${asked.id}/grant`)
      .set('Authorization', `Bearer ${token(OPERATOR)}`)
      .send({});

    // Deciding twice would either create a second organisation or lose the
    // first — the CHECK constraint would allow it, so the route must not.
    expect(again.status).toBe(409);
    expect(again.body.error).toBe('already_decided');

    // Asked of THIS request, not of the tenant table: `SELECT count(*) FROM
    // tenant` counts every tenant every other integration file created, which
    // is how this first read `expected 8 to be 1` in CI. What matters is that
    // the request still points at the organisation the first grant made.
    const { rows } = await pool.query<{ tenant_id: string }>(
      `SELECT tenant_id FROM access_request WHERE id = $1`,
      [asked.id],
    );
    expect(rows[0]?.tenant_id).toBe(first.body.tenantId);
  });

  it('declines without provisioning, and keeps the record', async () => {
    const asked = await knock(`${MARK}-declined@example.test`);
    const res = await request
      .post(`/api/access-requests/${asked.id}/decline`)
      .set('Authorization', `Bearer ${token(OPERATOR)}`)
      .send({ note: 'out of scope for now' });

    expect(res.status).toBe(200);
    const { rows } = await pool.query<{ state: string; tenant_id: string | null; decision_note: string }>(
      `SELECT state, tenant_id, decision_note FROM access_request WHERE id = $1`,
      [asked.id],
    );
    // The row is still there. `access_request` has no DELETE grant for anybody,
    // so a refusal cannot be made to disappear afterwards.
    expect(rows[0]).toMatchObject({
      state: 'declined',
      tenant_id: null,
      decision_note: 'out of scope for now',
    });
    // No SMTP is configured for integration, so the courtesy email cannot go —
    // and that is REPORTED rather than swallowed (workplan 0095 T5). The
    // decline still succeeded, which is the ordering this whole shape exists
    // for: the record is not hostage to a mail server.
    expect(res.body.notified).toBe('off');
  });

  it('does not email a request the operator declined QUIETLY', async () => {
    // The public form is rate-limited but still public, so junk reaches this
    // queue; mailing a refusal to a forged address means mailing a stranger.
    const asked = await knock(`${MARK}-quiet@example.test`);
    const res = await request
      .post(`/api/access-requests/${asked.id}/decline`)
      .set('Authorization', `Bearer ${token(OPERATOR)}`)
      .send({ notify: false });

    expect(res.status).toBe(200);
    // `skipped`, NOT `off`. They mean opposite things to the person reading the
    // screen: one is a choice they made, the other is a deployment that cannot
    // send and hands them a manual step. Collapsing them into a boolean would
    // tell an operator to go and email somebody they deliberately ignored.
    expect(res.body.notified).toBe('skipped');

    const { rows } = await pool.query<{ state: string }>(
      `SELECT state FROM access_request WHERE id = $1`,
      [asked.id],
    );
    // Quiet is about the email and nothing else — the record is identical.
    expect(rows[0]?.state).toBe('declined');
  });

  it('refuses a `notify` that is not a yes or a no', async () => {
    // Anything other than a boolean is a caller that thinks it is asking for
    // something; guessing which way it meant is how somebody gets mailed by
    // accident. zod refuses and the request is not decided at all.
    const asked = await knock(`${MARK}-badnotify@example.test`);
    const res = await request
      .post(`/api/access-requests/${asked.id}/decline`)
      .set('Authorization', `Bearer ${token(OPERATOR)}`)
      .send({ notify: 'no' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('invalid_body');
    const { rows } = await pool.query<{ state: string }>(
      `SELECT state FROM access_request WHERE id = $1`,
      [asked.id],
    );
    expect(rows[0]?.state).toBe('open');
  });

  it('GIVES the granted person the organisation they asked for, on a verified address', async () => {
    // The case the whole feature exists for, end to end — and its premise has
    // now changed TWICE, which is worth having written down.
    //
    // Originally `/api/me` bound every invitation addressed to a verified
    // address, silently, so reading your own account joined you to things.
    // Workplan 0099 replaced that with a question, and was right about the
    // event it was looking at: `members.ts` lets anybody inside an
    // organisation add any address to it.
    //
    // A GRANTED ACCESS REQUEST IS NOT THAT EVENT (migration 0021, owner
    // decision 2026-09-01). The person asked, an operator read the ask and
    // said yes, and this organisation was created FOR THEM with them as its
    // only owner. The owner walked it himself on 2026-09-01 and met "You have
    // been invited… Joining is your choice" over the thing he had asked for
    // and granted: the same question, asked twice, the second time in somebody
    // else's words.
    //
    // So it binds again — and the half that always mattered is unchanged and
    // still asserted first: an unverified address gets NOTHING.
    const email = `${MARK}-newcomer@example.test`;
    const asked = await knock(email);
    const granted = await request
      .post(`/api/access-requests/${asked.id}/grant`)
      .set('Authorization', `Bearer ${token(OPERATOR)}`)
      .send({});
    expect(granted.status).toBe(201);
    provisioned.push(granted.body.tenantId);

    // The grant records WHERE the row came from, which is the whole mechanism:
    // without it this membership is indistinguishable from one a stranger made.
    const origin = await pool.query<{ origin: string }>(
      `SELECT origin FROM tenant_member WHERE tenant_id = $1`,
      [granted.body.tenantId],
    );
    expect(origin.rows[0]?.origin).toBe('requested');

    const signIn = (verified: boolean) =>
      request.get('/api/me').set(
        'Authorization',
        `Bearer ${jwt.sign(
          verified ? { sub: 'newcomer-sub', email, email_verified: true } : { sub: 'newcomer-sub', email },
          process.env.JWT_SECRET!,
        )}`,
      );

    // First: the issuer does NOT say the address is verified. Nothing happens
    // at all — otherwise whoever registers an address inherits what was granted
    // to it, which is the one way this could become somebody else's
    // organisation.
    const unverified = await signIn(false);
    expect(unverified.status).toBe(200);
    expect(unverified.body.tenants).toEqual([]);
    expect(unverified.body.invitations).toEqual([]);
    const untouched = await pool.query<{ user_id: string; status: string }>(
      `SELECT user_id, status FROM tenant_member WHERE tenant_id = $1`,
      [granted.body.tenantId],
    );
    expect(untouched.rows[0]?.status).toBe('invited');
    expect(untouched.rows[0]?.user_id.startsWith('pending:')).toBe(true);

    // Then: the same person, with the claim the issuer is supposed to make.
    // One request, and they own the organisation they asked for.
    const verified = await signIn(true);
    expect(verified.status).toBe(200);
    expect(verified.body.tenantId).toBe(granted.body.tenantId);
    expect(verified.body.role).toBe('owner');
    expect(verified.body.tenants).toHaveLength(1);
    // And NOT offered as an invitation, which is the screen the owner met.
    expect(verified.body.invitations).toEqual([]);

    const { rows } = await pool.query<{ user_id: string; status: string; origin: string }>(
      `SELECT user_id, status, origin FROM tenant_member WHERE tenant_id = $1`,
      [granted.body.tenantId],
    );
    expect(rows[0]).toMatchObject({ user_id: 'newcomer-sub', status: 'active' });
    // The origin is never rewritten by the claim: how the row came to exist is
    // a fact about the past, and the statement that binds it says nothing
    // about it.
    expect(rows[0]?.origin).toBe('requested');

    // Idempotent, because `/api/me` runs on every request this client makes.
    // A second pass must converge rather than write again.
    const again = await signIn(true);
    expect(again.body.tenantId).toBe(granted.body.tenantId);
    expect(again.body.tenants).toHaveLength(1);
  });

  it('still ASKS about an organisation somebody else put this address in', async () => {
    // The other half of the same column, and the reason it exists rather than
    // "just bind everything again": workplan 0099's decision is untouched. A
    // row somebody else made is still a question with an answer, and being
    // joined to a stranger's organisation by reading your own account is still
    // the defect it always was.
    const email = `${MARK}-invitee@example.test`;
    const asked = await knock(email);
    const granted = await request
      .post(`/api/access-requests/${asked.id}/grant`)
      .set('Authorization', `Bearer ${token(OPERATOR)}`)
      .send({});
    expect(granted.status).toBe(201);
    provisioned.push(granted.body.tenantId);

    // Re-labelled as what `members.ts` writes — the same row shape, a different
    // origin. Cheaper than standing up a second organisation with a member in
    // it, and it isolates the ONE field this behaviour turns on.
    await pool.query(`UPDATE tenant_member SET origin = 'invited' WHERE tenant_id = $1`, [
      granted.body.tenantId,
    ]);

    const me = await request.get('/api/me').set(
      'Authorization',
      `Bearer ${jwt.sign(
        { sub: 'invitee-sub', email, email_verified: true },
        process.env.JWT_SECRET!,
      )}`,
    );
    expect(me.status).toBe(200);
    expect(me.body.tenants).toEqual([]);
    expect(me.body.invitations).toHaveLength(1);
    expect(me.body.invitations[0]).toMatchObject({
      tenantId: granted.body.tenantId,
      role: 'owner',
    });

    const stillOpen = await pool.query<{ user_id: string; status: string }>(
      `SELECT user_id, status FROM tenant_member WHERE tenant_id = $1`,
      [granted.body.tenantId],
    );
    expect(stillOpen.rows[0]?.status).toBe('invited');
    expect(stillOpen.rows[0]?.user_id.startsWith('pending:')).toBe(true);
  });

  it('records a REFUSAL that names nobody, and stops offering it', async () => {
    // The answer that had nowhere to go before 0099. Asserted here as well as
    // under RLS because this is the path a person actually takes, and because
    // the property worth guarding — a refusal names nobody — has to survive the
    // route, not only the policy.
    const email = `${MARK}-refuser@example.test`;
    const asked = await knock(email);
    const granted = await request
      .post(`/api/access-requests/${asked.id}/grant`)
      .set('Authorization', `Bearer ${token(OPERATOR)}`)
      .send({});
    expect(granted.status).toBe(201);
    provisioned.push(granted.body.tenantId);

    // Re-labelled as somebody else's invitation (migration 0021): since a
    // `requested` row binds on first sign-in, an invitation to DECLINE is by
    // definition one this person did not ask for. The property under test is
    // unchanged — it is about `declineInvitation` and 0008's WITH CHECK — but
    // the fixture now describes a situation that can actually happen.
    await pool.query(`UPDATE tenant_member SET origin = 'invited' WHERE tenant_id = $1`, [
      granted.body.tenantId,
    ]);

    const bearer = `Bearer ${jwt.sign(
      { sub: 'refuser-sub', email, email_verified: true },
      process.env.JWT_SECRET!,
    )}`;

    const declined = await request
      .post(`/api/invitations/${granted.body.tenantId}/decline`)
      .set('Authorization', bearer)
      .send({});
    expect(declined.status).toBe(200);
    expect(declined.body.outcome).toBe('declined');

    const { rows } = await pool.query<{ user_id: string; status: string }>(
      `SELECT user_id, status FROM tenant_member WHERE tenant_id = $1`,
      [granted.body.tenantId],
    );
    expect(rows[0]?.status).toBe('declined');
    // Migration 0008's WITH CHECK, read from the outside: the row records that
    // the ADDRESS refused, and links the person to nothing.
    expect(rows[0]?.user_id.startsWith('pending:')).toBe(true);
    expect(rows[0]?.user_id).not.toBe('refuser-sub');

    // And it is not offered again — declining is an answer, unlike skipping.
    const after = await request.get('/api/me').set('Authorization', bearer);
    expect(after.body.invitations).toEqual([]);
    expect(after.body.tenants).toEqual([]);

    // Answering twice is a 404, not a second refusal: there is no open
    // invitation there any more, and to this caller that row is now not found.
    const again = await request
      .post(`/api/invitations/${granted.body.tenantId}/decline`)
      .set('Authorization', bearer)
      .send({});
    expect(again.status).toBe(404);
    expect(again.body.error).toBe('invitation_not_found');
  });
});
