// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE LINK PER PERSON, ISSUED, OPENED AND GRANTED (ADR-0035, amended
 * 2026-09-29; workplan 0153 T5 (b), slice 2).
 *
 * Anna has four migrations: their Google account's calendar to one destination
 * and its contacts to another, their work Gmail through that connection's own
 * Google client, and an old IMAP mailbox. One link:
 *
 *  - is issued for them, and refused for a person with nothing a link can
 *    serve, with each migration's own reason;
 *  - opens a page per Google account, naming where each migration goes, with
 *    no migration id and nothing of the IMAP mailbox;
 *  - asks each account once, for every scope its migrations need, through the
 *    client they share, and the account Google offers first is that account;
 *  - lands one token on every migration the page listed for the account, and
 *    nothing on the others, with an audit row each;
 *  - stays live until every account is granted, and is spent then;
 *  - stores nothing for the wrong account, a revoked link, or a migration that
 *    left them since the page was opened;
 *  - made while every account is connected, asks each of them again, and is
 *    spent once each has been connected through it (managed migration 0036);
 *  - starts what it granted by itself when Anna's move already runs (start
 *    when granted, the owner's answer of 2026-10-03), and nothing otherwise;
 *  - and Anna's page is told which of their migrations wait for it, and what
 *    it does to each when it lands;
 *  - and ONE LINK does both jobs (workplan 0176 T4; managed migration 0082):
 *    it is made with how long it asks, opens the page that asks until then,
 *    lands every sign-in back on its own address, makes no second link, is
 *    not spent, and is the person's page before and after.
 *
 * PGlite as `app_user`, both chains. Google's token endpoint is the one thing
 * stubbed, as in `grant.unit.test.ts`. The names are invented.
 */

process.env.SECRET_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { landedOn } from '../__tests__/where-a-sign-in-landed.ts';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { LEGAL_VERSIONS, recordAcceptance, runManagedMigrations } from '@openmig/managed';
import { PgMigrationStatusStore, withTenant } from '@openmig/ledger';
import { SecretStore } from '@openmig/core/secret-store';
import { join } from 'node:path';
import type { MappingId, TenantId } from '@openmig/shared';
import { specChecker } from '../__tests__/doors-that-start-work.ts';

// UUID family 0153c5d0-…, unused elsewhere in the repo.
const U = (n: string) => `0153c5d0-e29b-41d4-a716-4466554430${n}`;
const TENANT = U('01');
const OTHER_TENANT = U('02');
const ACCOUNT_CONN = U('11');
const WORK_CONN = U('12');
const IMAP_CONN = U('13');
const TARGET_CONN = U('14');
const ACCOUNT_BOX = U('21');
const WORK_BOX = U('22');
const IMAP_BOX = U('23');
const T1_BOX = U('24');
const T2_BOX = U('25');
/** Anna's four. */
const CAL = U('31');
const CONTACTS = U('32');
const WORK_MAIL = U('33');
const OLD_MAIL = U('34');
/** Bram's one, which no link can serve. */
const BRAM_MAIL = U('35');
const ANNA = U('41');
const BRAM = U('42');
const CARL = U('43');
const THEIR_PERSON = U('44');

const DEPLOYMENT_CLIENT_ID = 'deployment.apps.googleusercontent.com';
const WORK_CLIENT_ID = 'work.apps.googleusercontent.com';
const REFRESH = '1//a-granted-refresh-token';

const CHECKER = specChecker(join(import.meta.dirname, '..', '..', 'docs', 'openapi.yaml'));
/** Whether a body is what the spec documents for this door and status. */
function documented(spec: string, method: 'get' | 'post', status: string, body: unknown): boolean {
  const { schema } = CHECKER.responseSchema({ name: spec, path: spec, spec, method, accepted: 200 } as never, status);
  return CHECKER.satisfies(schema, body);
}

let driver: LedgerDriver;
let caller: { tenantId?: string; userId?: string; userRole?: string } = {};

// Every text final, so a deployment that runs the Alpha asks (0139 T3), as
// `link-routes.unit.test.ts` sets it: which texts really are drafts is
// `scripts/a-version-the-tester-accepted`'s.
vi.mock('@openmig/managed', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/managed')>();
  return { ...actual, LEGAL_DRAFTS: { alpha: false, privacy: false, terms: false } };
});

// The first pass a grant starts (start when granted): counted, never sent.
const enqueued: string[] = [];
vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (__testing__/a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('../__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), (_taskId: string, payload: Record<string, unknown>) => {
      enqueued.push(String(payload.mappingId));
      return `run-${enqueued.length}`;
  }),
);

vi.mock('./../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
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

const { default: peopleRoutes } = await import('./people.ts');
const { default: grantRoutes } = await import('./grant.ts');
const { default: viewRoutes } = await import('./view.ts');
const { default: googleOauthRoutes } = await import('./migrations/google-oauth-routes.ts');
const { googleAccountConsent, isRefusal } = await import('./migrations/google-account-consent.ts');
const { SIGNED_IN_ACCOUNT_SCOPES } = await import('./migrations/signed-in-account.ts');

const app = express();
app.use(express.json());
app.use('/api/people', peopleRoutes);
app.use('/api/grant', grantRoutes);
app.use('/api/view', viewRoutes);
app.use('/api/migrations', googleOauthRoutes);

/** An ID token as Google's token endpoint answers it. */
function idTokenFor(email: string, aud: string): string {
  const part = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const claims = { iss: 'https://accounts.google.com', aud, sub: '1', email, email_verified: true };
  return `${part({ alg: 'RS256' })}.${part(claims)}.sig`;
}

/** Who Google says signed in, per test; the scope granted is whatever was asked. */
let signsInAs = 'anna@gmail.com';
let askedScope = '';
let askedClient = DEPLOYMENT_CLIENT_ID;

async function q(sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sql, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

const tokenOf = async (mappingId: string): Promise<string | null> => {
  const [row] = await q('SELECT source_secret_ref FROM mailbox_mapping WHERE id = $1', [mappingId]);
  const ref = row?.source_secret_ref as string | null;
  return ref ? String(SecretStore.decryptCredentials(ref).refreshToken) : null;
};

const issue = (personId: string, body: Record<string, unknown> = {}) =>
  request(app).post(`/api/people/${personId}/links`).send(body);

/** The token's path segment from an issued URL. */
const tokenIn = (url: string) => url.slice(url.lastIndexOf('/grant/') + '/grant/'.length);

/** Press the account's button, and come back from Google as `signsInAs`. */
async function grant(token: string, account: string) {
  const started = await request(app).post(`/api/grant/${token}/google/authorize`).send({ account });
  expect(started.status, JSON.stringify(started.body)).toBe(200);
  const url = new URL(started.body.url);
  askedScope = url.searchParams.get('scope')!;
  askedClient = url.searchParams.get('client_id')!;
  const state = url.searchParams.get('state')!;
  return { url, callback: () => request(app).get('/api/migrations/google/callback').query({ state, code: 'c' }) };
}

beforeAll(async () => {
  process.env.API_URL = 'https://api.example';
  process.env.WEB_URL = 'https://app.example';
  process.env.GOOGLE_OAUTH_CLIENT_ID = DEPLOYMENT_CLIENT_ID;
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'not-a-real-deployment-secret';
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });

  vi.stubGlobal('fetch', async () =>
    new Response(
      JSON.stringify({ refresh_token: REFRESH, scope: askedScope, id_token: idTokenFor(signsInAs, askedClient) }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ),
  );

  const workCreds = JSON.stringify(
    SecretStore.encryptCredentials({
      username: 'anna@work.example',
      clientId: WORK_CLIENT_ID,
      clientSecret: 'not-a-real-work-secret',
    }).encrypted,
  );
  await q('INSERT INTO tenant (id, name) VALUES ($1, $2), ($3, $4)', [TENANT, 'Acme Legal', OTHER_TENANT, 'Other BV']);
  // Room for everything this file runs at the same time: an agreed Extra
  // large (workplan 0109 T6). This file is not about the tier's paths, which
  // `a-start-past-the-tier.unit.test.ts` holds.
  await q(
    `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by)
     VALUES ($1, 'tier', 'large', 6000, 0, 'room for the test')`,
    [TENANT],
  );
  await q(`INSERT INTO tenant_member (tenant_id, user_id, email, role) VALUES ($1, 'pat', 'owner@example.org', 'admin')`, [TENANT]);
  await q(
    // The IMAP mailbox and the Nextcloud are the owner's own, with the owner's
    // password: since workplan 0174 one without would be asked of Anna too.
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref) VALUES
       ($1,$4,'source','google','anna','{"user":"anna@gmail.com"}'::jsonb,'connected',NULL),
       ($2,$4,'source','imap','old','{"user":"anna@old.example","host":"imap.old.example"}'::jsonb,'connected',$5),
       ($3,$4,'target','nextcloud','nc','{"host":"cloud.example.org","port":443}'::jsonb,'connected',$5)`,
    [ACCOUNT_CONN, IMAP_CONN, TARGET_CONN, TENANT, JSON.stringify(SecretStore.encryptCredentials({ password: 'the-owners' }).encrypted)],
  );
  await q(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
     VALUES ($1,$2,'source','gmail','work','{}'::jsonb,'connected',$3)`,
    [WORK_CONN, TENANT, workCreds],
  );
  for (const [box, conn] of [
    [ACCOUNT_BOX, ACCOUNT_CONN],
    [WORK_BOX, WORK_CONN],
    [IMAP_BOX, IMAP_CONN],
    [T1_BOX, TARGET_CONN],
    [T2_BOX, TARGET_CONN],
  ]) {
    await q(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@example.invalid')`,
      [box, TENANT, conn],
    );
  }
  for (const [m, box, target] of [
    [CAL, ACCOUNT_BOX, T1_BOX],
    [CONTACTS, ACCOUNT_BOX, T2_BOX],
    [WORK_MAIL, WORK_BOX, T1_BOX],
    [OLD_MAIL, IMAP_BOX, T1_BOX],
    [BRAM_MAIL, IMAP_BOX, T2_BOX],
  ]) {
    await q(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, target_config_override, status)
       VALUES ($1,$2,$3,$4,'{"user":"anna@cloud.example.org"}'::jsonb,'paused')`,
      [m, TENANT, box, target],
    );
  }
  await q(
    `INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'calendar',true), ($1,$3,'contact',true)`,
    [TENANT, CAL, CONTACTS],
  );
  await q(
    `INSERT INTO person (id, tenant_id, display_name) VALUES ($1,$4,'Anna'), ($2,$4,'Bram'), ($3,$4,'Carl'), ($5,$6,'Dora')`,
    [ANNA, BRAM, CARL, TENANT, THEIR_PERSON, OTHER_TENANT],
  );
  for (const [m, p] of [
    [CAL, ANNA],
    [CONTACTS, ANNA],
    [WORK_MAIL, ANNA],
    [OLD_MAIL, ANNA],
    [BRAM_MAIL, BRAM],
  ]) {
    await q('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [m, p, TENANT]);
  }
  // Both migration chains on a new PGlite: 120 s, the time its siblings get
  // (#2371). On 2026-12-08 one's 30 s ran out on a slow runner, no test failing.
}, 120_000);

afterAll(async () => {
  vi.unstubAllGlobals();
  delete process.env.GOOGLE_OAUTH_CLIENT_ID;
  delete process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  await driver.end?.();
});

beforeEach(async () => {
  caller = { tenantId: TENANT, userId: 'pat', userRole: 'owner' };
  signsInAs = 'anna@gmail.com';
  await q('DELETE FROM person_link');
  await q(`UPDATE mailbox_mapping SET source_secret_ref = NULL, grant_withdrawn_at = NULL, status = 'paused'`);
  await q('DELETE FROM path_lifecycle');
  await q('DELETE FROM audit_log');
  enqueued.length = 0;
  for (const m of [CONTACTS, WORK_MAIL]) {
    await q(
      `INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
      [m, ANNA, TENANT],
    );
  }
});

describe('issuing a person’s grant link', () => {
  it('issues one for Anna, and says its URL once', async () => {
    const res = await issue(ANNA);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.purpose).toBe('grant');
    expect(res.body.url).toMatch(/^https:\/\/app\.example\/grant\/p\.[0-9a-f-]{36}\./);
    expect(res.body.asksAgain).toBe(false);
    const rows = await q('SELECT person_id, purpose, created_by, asks_again FROM person_link');
    expect(rows).toEqual([{ person_id: ANNA, purpose: 'grant', created_by: 'pat', asks_again: null }]);

    expect(documented('/api/people/{personId}/links', 'post', '201', res.body), JSON.stringify(res.body)).toBe(true);

    const listed = await request(app).get(`/api/people/${ANNA}/links`);
    expect(documented('/api/people/{personId}/links', 'get', '200', listed.body)).toBe(true);
    expect(listed.body.links).toHaveLength(1);
    expect(listed.body.links[0].state).toBe('live');
    expect(JSON.stringify(listed.body)).not.toContain(tokenIn(res.body.url).split('.')[2]);
  });

  it('refuses a person with nothing a link can serve, with each migration’s own reason', async () => {
    const bram = await issue(BRAM);
    expect(bram.status).toBe(409);
    expect(bram.body.error).toBe('nothing_to_grant');
    expect(bram.body.message).toMatch(/^None of Bram's migrations can be granted through a link\. /);
    expect(bram.body.message).toMatch(/Google/);
    expect(bram.body).not.toHaveProperty('reason');
    expect(documented('/api/people/{personId}/links', 'post', '409', bram.body)).toBe(true);

    const carl = await issue(CARL);
    expect(carl.status).toBe(409);
    expect(carl.body.message).toBe('Carl has no migrations yet. Add one before making a link.');
    expect(await q('SELECT id FROM person_link')).toEqual([]);
  });

  it('offers a progress link too (slice 3), and no expiry it does not offer for the purpose', async () => {
    const view = await issue(ANNA, { purpose: 'view' });
    expect(view.status, JSON.stringify(view.body)).toBe(201);
    expect(view.body.url).toMatch(/^https:\/\/app\.example\/view\/p\./);
    expect(view.body.expiryDays).toBe(90);
    const notOffered = await issue(ANNA, { expiryDays: 90 });
    expect(notOffered.status).toBe(400);
    // In the one shape (workplan 0182 T3): what to send, as `message`.
    expect(notOffered.body.error).toBe('invalid_body');
    expect(notOffered.body.message).toMatch(/^Send \{ purpose, expiryDays, voice \}\. The expiries offered, in days, are/);
    expect((await issue(ANNA, { purpose: 'view', expiryDays: 7 })).status).toBe(400);
    expect((await issue(ANNA, { expiryDays: 30 })).status).toBe(201);
  });

  it('is an owner’s or an admin’s to issue and revoke, and never for another organisation’s person', async () => {
    caller = { tenantId: TENANT, userId: 'vic', userRole: 'viewer' };
    expect((await issue(ANNA)).status).toBe(403);
    caller = { tenantId: TENANT, userId: 'pat', userRole: 'owner' };
    expect((await issue(THEIR_PERSON)).status).toBe(404);

    const issued = await issue(ANNA);
    const revoke = (id: string) => request(app).delete(`/api/people/${ANNA}/links/${id}`);
    expect((await revoke(issued.body.id)).body).toEqual({ revoked: true });
    expect((await revoke(issued.body.id)).body).toEqual({ revoked: false });
    const unknown = await revoke(U('99'));
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({ error: 'link_not_found', message: 'No such link for this person' });
    expect((await revoke('not-an-id')).body).toEqual({ error: 'link_not_found', message: 'No such link for this person' });
    expect((await request(app).get(`/api/grant/${tokenIn(issued.body.url)}`)).status).toBe(401);
  });
});

describe('the page a person’s link opens', () => {
  it('names each Google account and where its migrations go, with no migration id and nothing of the IMAP mailbox', async () => {
    const token = tokenIn((await issue(ANNA)).body.url);
    const res = await request(app).get(`/api/grant/${token}`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({ kind: 'person', organisation: 'Acme Legal', askedBy: 'owner@example.org' });
    expect(documented('/api/grant/{link}', 'get', '200', res.body), JSON.stringify(res.body)).toBe(true);

    const accounts = res.body.accounts as Array<Record<string, unknown>>;
    expect(accounts.map((a) => a.account)).toEqual(['anna@gmail.com', 'anna@work.example']);
    expect(accounts[0]).toMatchObject({ granted: false, domains: ['calendar', 'contact'], notReady: null });
    expect(accounts[0]!.migrations).toEqual([
      {
        domains: ['calendar'],
        to: { provider: 'nextcloud', host: 'cloud.example.org', account: 'anna@cloud.example.org' },
        // Where it comes from, which a destination's card names (workplan 0174 §4.1).
        from: { provider: 'google', account: 'anna@gmail.com' },
        granted: false,
        // The owner's own Nextcloud: they can open the copy too (the owner's decisions of 2026-11-26).
        theOrganisationOpensIt: true,
      },
      {
        domains: ['contact'],
        to: { provider: 'nextcloud', host: 'cloud.example.org', account: 'anna@cloud.example.org' },
        // Where it comes from, which a destination's card names (workplan 0174 §4.1).
        from: { provider: 'google', account: 'anna@gmail.com' },
        granted: false,
        // The owner's own Nextcloud: they can open the copy too (the owner's decisions of 2026-11-26).
        theOrganisationOpensIt: true,
      },
    ]);
    expect(accounts[1]).toMatchObject({ granted: false, domains: ['email'] });

    const said = JSON.stringify(res.body);
    for (const id of [CAL, CONTACTS, WORK_MAIL, OLD_MAIL, ANNA, TENANT]) expect(said).not.toContain(id);
    expect(said).not.toContain('imap.old.example');
  });

  it('asks each account once, for every scope its migrations need, and offers that account first', async () => {
    const token = tokenIn((await issue(ANNA)).body.url);
    const { url } = await grant(token, 'anna@gmail.com');
    expect(url.searchParams.get('client_id')).toBe(DEPLOYMENT_CLIENT_ID);
    expect(url.searchParams.get('login_hint')).toBe('anna@gmail.com');
    // Exactly what one migration copying both types would ask for: the
    // account kind's own table, read through the product's own function.
    const both = googleAccountConsent(['calendar', 'contact'], {});
    if (isRefusal(both)) throw new Error(both.reason);
    expect(url.searchParams.get('scope')!.split(' ').sort()).toEqual(
      [...both.scope.split(' '), ...SIGNED_IN_ACCOUNT_SCOPES].sort(),
    );

    const work = await grant(token, 'anna@work.example');
    expect(work.url.searchParams.get('client_id')).toBe(WORK_CLIENT_ID);
    expect(work.url.toString()).not.toContain('not-a-real-work-secret');
  });

  it('refuses an account the link does not ask for', async () => {
    const token = tokenIn((await issue(ANNA)).body.url);
    const res = await request(app).post(`/api/grant/${token}/google/authorize`).send({ account: 'anna@old.example' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('not_this_account');
  });
});

describe('the grant lands on what the page listed', () => {
  it('stores one token on both of the account’s migrations and nothing on the others, and the link stays live', async () => {
    const token = tokenIn((await issue(ANNA)).body.url);
    const { callback } = await grant(token, 'anna@gmail.com');
    const ended = await callback();
    // The work account is left, so they land back on their link (workplan
    // 0189 T15, F24), and the answer is that redirect alone.
    expect(landedOn(ended)).toBe(`https://app.example/grant/${token}`);
    expect(JSON.stringify(ended.headers)).not.toContain(REFRESH);

    expect(await tokenOf(CAL)).toBe(REFRESH);
    expect(await tokenOf(CONTACTS)).toBe(REFRESH);
    expect(await tokenOf(WORK_MAIL)).toBeNull();
    expect(await tokenOf(OLD_MAIL)).toBeNull();

    const audit = await q(`SELECT detail FROM audit_log WHERE action = 'mapping.granted' ORDER BY at`);
    expect(audit.map((r) => (r.detail as { mappingId: string }).mappingId).sort()).toEqual([CAL, CONTACTS].sort());
    expect(audit.every((r) => (r.detail as { personLinkId?: string }).personLinkId)).toBe(true);

    const page = await request(app).get(`/api/grant/${token}`);
    expect(page.status).toBe(200);
    expect(page.body.accounts.map((a: { granted: boolean }) => a.granted)).toEqual([true, false]);
    const again = await request(app).post(`/api/grant/${token}/google/authorize`).send({ account: 'anna@gmail.com' });
    expect(again.body.error).toBe('already_granted');
  });

  it('is spent once every account on it is granted', async () => {
    const token = tokenIn((await issue(ANNA)).body.url);
    await (await grant(token, 'anna@gmail.com')).callback();
    signsInAs = 'anna@work.example';
    const ended = await (await grant(token, 'anna@work.example')).callback();
    // The last one lands on their own page (workplan 0189 T15, F24).
    expect(landedOn(ended)).toMatch(/^https:\/\/app\.example\/view\/p\./);
    expect(await tokenOf(WORK_MAIL)).toBe(REFRESH);

    // The grant link: the last ending also mints their progress link (slice
    // 3), and the one before it none, since it went back to the link.
    expect(await q(`SELECT id FROM person_link WHERE purpose = 'view'`)).toHaveLength(1);
    const [row] = await q(`SELECT used_at FROM person_link WHERE purpose = 'grant'`);
    expect(row?.used_at).toBeTruthy();
    expect((await request(app).get(`/api/grant/${token}`)).status).toBe(401);
  });

  it('stores nothing for another account, records the refusal, and the link still works', async () => {
    const token = tokenIn((await issue(ANNA)).body.url);
    const { callback } = await grant(token, 'anna@gmail.com');
    signsInAs = 'someone.else@gmail.com';
    const ended = await callback();
    expect(ended.status).toBe(403);
    expect(await tokenOf(CAL)).toBeNull();
    expect(await tokenOf(CONTACTS)).toBeNull();
    const refused = await q(`SELECT detail FROM audit_log WHERE action = 'mapping.grant_refused'`);
    expect(refused).toHaveLength(2);
    expect(JSON.stringify(refused)).not.toContain('someone.else');
    expect((await request(app).get(`/api/grant/${token}`)).status).toBe(200);
  });

  it('stores nothing when the owner revoked the link while the consent was at Google', async () => {
    const issued = await issue(ANNA);
    const { callback } = await grant(tokenIn(issued.body.url), 'anna@gmail.com');
    await request(app).delete(`/api/people/${ANNA}/links/${issued.body.id}`);
    const ended = await callback();
    expect(ended.status).toBe(409);
    expect(await tokenOf(CAL)).toBeNull();
    expect(await tokenOf(CONTACTS)).toBeNull();
  });

  it('does not grant a migration that left the person after the page was opened', async () => {
    const token = tokenIn((await issue(ANNA)).body.url);
    const { callback } = await grant(token, 'anna@gmail.com');
    await q('DELETE FROM person_migration WHERE mapping_id = $1', [CONTACTS]);
    const ended = await callback();
    landedOn(ended);
    expect(await tokenOf(CAL)).toBe(REFRESH);
    expect(await tokenOf(CONTACTS)).toBeNull();
  });
});

describe('a link made while every account is connected asks each again (managed migration 0036)', () => {
  /** A token each of Anna's Google migrations holds, which Google may no longer honour. */
  const OLD = '1//a-token-google-no-longer-honours';
  const connectEverything = async () => {
    const ref = JSON.stringify(SecretStore.encryptCredentials({ refreshToken: OLD }).encrypted);
    await q('UPDATE mailbox_mapping SET source_secret_ref = $1 WHERE id IN ($2, $3, $4)', [ref, CAL, CONTACTS, WORK_MAIL]);
  };
  const again = (page: { body: { accounts: Array<{ again: boolean }> } }) => page.body.accounts.map((a) => a.again);

  it('is issued rather than refused, says so, and remembers what it asks for', async () => {
    await connectEverything();
    const res = await issue(ANNA);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.asksAgain).toBe(true);
    expect(documented('/api/people/{personId}/links', 'post', '201', res.body)).toBe(true);
    // One name for each of the two accounts, and no migration's: two of the three read one account.
    const [row] = await q('SELECT asks_again FROM person_link');
    expect(row?.asks_again).toHaveLength(2);
    for (const mapping of [CAL, CONTACTS, WORK_MAIL]) expect(row?.asks_again).not.toContain(mapping);
  });

  it('offers each account again, and is spent once each has been connected through it', async () => {
    await connectEverything();
    const token = tokenIn((await issue(ANNA)).body.url);
    const page = await request(app).get(`/api/grant/${token}`);
    expect(page.body.accounts.map((a: { granted: boolean }) => a.granted)).toEqual([true, true]);
    expect(again(page)).toEqual([true, true]);
    expect(documented('/api/grant/{link}', 'get', '200', page.body), JSON.stringify(page.body)).toBe(true);

    landedOn(await (await grant(token, 'anna@gmail.com')).callback());
    expect(await tokenOf(CAL)).toBe(REFRESH);
    expect(await tokenOf(CONTACTS)).toBe(REFRESH);
    expect(await tokenOf(WORK_MAIL)).toBe(OLD);
    const between = await request(app).get(`/api/grant/${token}`);
    expect(between.status).toBe(200);
    expect(again(between)).toEqual([false, true]);
    const twice = await request(app).post(`/api/grant/${token}/google/authorize`).send({ account: 'anna@gmail.com' });
    expect(twice.body.error).toBe('already_granted');

    signsInAs = 'anna@work.example';
    landedOn(await (await grant(token, 'anna@work.example')).callback());
    expect(await tokenOf(WORK_MAIL)).toBe(REFRESH);
    const [row] = await q(`SELECT used_at, asks_again FROM person_link WHERE purpose = 'grant'`);
    expect(row?.used_at).toBeTruthy();
    expect(row?.asks_again).toEqual([]);
  });

  it('stops asking for a migration that left the person', async () => {
    await connectEverything();
    const token = tokenIn((await issue(ANNA)).body.url);
    await q('DELETE FROM person_migration WHERE mapping_id = $1', [WORK_MAIL]);
    landedOn(await (await grant(token, 'anna@gmail.com')).callback());
    const [row] = await q(`SELECT used_at FROM person_link WHERE purpose = 'grant'`);
    expect(row?.used_at).toBeTruthy();
  });
});

describe('what a grant lets start (start when granted, per person; the owner, 2026-10-03)', () => {
  it('starts the migrations it landed on that never ran, when Anna’s move was started', async () => {
    // Anna's old IMAP mailbox was started: their move was.
    await q(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [OLD_MAIL]);
    const token = tokenIn((await issue(ANNA)).body.url);
    landedOn(await (await grant(token, 'anna@gmail.com')).callback());

    const statuses = await q('SELECT id, status FROM mailbox_mapping WHERE id IN ($1, $2, $3) ORDER BY id', [
      CAL,
      CONTACTS,
      WORK_MAIL,
    ]);
    expect(statuses).toEqual([
      { id: CAL, status: 'active' },
      { id: CONTACTS, status: 'active' },
      { id: WORK_MAIL, status: 'paused' },
    ]);
    expect([...enqueued].sort()).toEqual([CAL, CONTACTS].sort());
  });

  it('starts nothing when nothing of Anna’s was ever started: the counts appear, and the owner presses Start', async () => {
    const token = tokenIn((await issue(ANNA)).body.url);
    landedOn(await (await grant(token, 'anna@gmail.com')).callback());
    expect(await q(`SELECT id FROM mailbox_mapping WHERE status = 'active'`)).toEqual([]);
    expect(enqueued).toEqual([]);
  });
});

describe('what Anna’s page is told waits for their grant', () => {
  const awaiting = (personId: string) => request(app).get(`/api/people/${personId}/awaiting-grant`);
  /** What each migration's grant does, without the accounts it waits for (pinned once, below). */
  const thens = async (personId: string) =>
    ((await awaiting(personId)).body.migrations as Array<{ mappingId: string; then: string }>).map(
      ({ mappingId, then }) => ({ mappingId, then }),
    );
  const withAToken = JSON.stringify(SecretStore.encryptCredentials({ refreshToken: REFRESH }).encrypted);

  it('names each migration their link asks for, by account: the owner starts them while nothing of Anna’s was ever started', async () => {
    const res = await awaiting(ANNA);
    expect(res.status).toBe(200);
    expect(documented('/api/people/{personId}/awaiting-grant', 'get', '200', res.body), JSON.stringify(res.body)).toBe(
      true,
    );
    // Their Google account's two, then their work Gmail; the IMAP mailbox waits for nobody.
    // Each names the account it waits for (0174 §4.6); a sign-in has no tries.
    const google = [{ role: 'source', way: 'sign-in', account: 'anna@gmail.com' }];
    expect(res.body).toEqual({
      migrations: [
        { mappingId: CAL, then: 'review_and_start', waitsFor: google },
        { mappingId: CONTACTS, then: 'review_and_start', waitsFor: google },
        {
          mappingId: WORK_MAIL,
          then: 'review_and_start',
          waitsFor: [{ role: 'source', way: 'sign-in', account: 'anna@work.example' }],
        },
      ],
    });
  });

  it('says they start by themselves once Anna’s move was started, which is what a grant then does', async () => {
    await q(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [OLD_MAIL]);
    expect(await thens(ANNA)).toEqual([
      { mappingId: CAL, then: 'starts_by_itself' },
      { mappingId: CONTACTS, then: 'starts_by_itself' },
      { mappingId: WORK_MAIL, then: 'starts_by_itself' },
    ]);

    // And it is what happens: the grant for their Google account starts both of its migrations.
    const token = tokenIn((await issue(ANNA)).body.url);
    landedOn(await (await grant(token, 'anna@gmail.com')).callback());
    expect([...enqueued].sort()).toEqual([CAL, CONTACTS].sort());
    expect(await thens(ANNA)).toEqual([{ mappingId: WORK_MAIL, then: 'starts_by_itself' }]);
  });

  it('says they still start by themselves when Anna’s move is paused since it was started (the owner: "was ever started")', async () => {
    // The old IMAP mailbox ran, and is paused now: its path stays.
    await q(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, updated_at)
       VALUES ($1,$2,'email','paused',now(),now())`,
      [TENANT, OLD_MAIL],
    );
    expect(await thens(ANNA)).toEqual([
      { mappingId: CAL, then: 'starts_by_itself' },
      { mappingId: CONTACTS, then: 'starts_by_itself' },
      { mappingId: WORK_MAIL, then: 'starts_by_itself' },
    ]);
  });

  it('leaves out one connected or finished, and says one that ran is waiting to be connected again', async () => {
    // The calendar ran, and their grant was taken back since: its path stays, its token went.
    await q(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, updated_at)
       VALUES ($1,$2,'calendar','paused',now(),now())`,
      [TENANT, CAL],
    );
    await q('UPDATE mailbox_mapping SET source_secret_ref = $2 WHERE id = $1', [CONTACTS, withAToken]);
    await q(`UPDATE mailbox_mapping SET status = 'done' WHERE id = $1`, [WORK_MAIL]);
    expect(await thens(ANNA)).toEqual([{ mappingId: CAL, then: 'ran_before' }]);
  });

  it('leaves out an account two Google applications read, which their link cannot ask', async () => {
    // A third migration of their Google account, set up with an application of its own.
    const [conn, box, mapping] = [U('15'), U('26'), U('36')];
    const ownClient = JSON.stringify(
      SecretStore.encryptCredentials({
        username: 'anna@gmail.com',
        clientId: 'own.apps.googleusercontent.com',
        clientSecret: 'not-a-real-own-secret',
      }).encrypted,
    );
    await q(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
       VALUES ($1,$2,'source','gmail','own','{}'::jsonb,'connected',$3)`,
      [conn, TENANT, ownClient],
    );
    await q(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@example.invalid')`,
      [box, TENANT, conn],
    );
    await q(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, target_config_override, status)
       VALUES ($1,$2,$3,$4,'{"user":"anna@cloud.example.org"}'::jsonb,'paused')`,
      [mapping, TENANT, box, T1_BOX],
    );
    await q('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [mapping, ANNA, TENANT]);
    try {
      expect(await thens(ANNA)).toEqual([{ mappingId: WORK_MAIL, then: 'review_and_start' }]);
    } finally {
      await q('DELETE FROM person_migration WHERE mapping_id = $1', [mapping]);
      await q('DELETE FROM mailbox_mapping WHERE id = $1', [mapping]);
      await q('DELETE FROM mailbox WHERE id = $1', [box]);
      await q('DELETE FROM connection WHERE id = $1', [conn]);
    }
  });

  it('is empty for a person no link can serve, open to any member, and no other organisation’s', async () => {
    expect((await awaiting(BRAM)).body).toEqual({ migrations: [] });

    caller = { tenantId: TENANT, userId: 'val', userRole: 'viewer' };
    expect((await awaiting(ANNA)).body.migrations).toHaveLength(3);

    for (const person of [THEIR_PERSON, 'not-an-id']) {
      const res = await awaiting(person);
      expect(res.status).toBe(404);
      expect(res.body.error).toBe('person_not_found');
    }
  });
});

describe('a person’s grant link waits until the texts are accepted (0139 T3)', () => {
  const had = process.env.OWNPACE_STAGE;
  beforeAll(() => {
    process.env.OWNPACE_STAGE = 'alpha';
  });
  afterAll(() => {
    if (had === undefined) delete process.env.OWNPACE_STAGE;
    else process.env.OWNPACE_STAGE = had;
  });

  it('is refused to a member who has not accepted them, writing nothing, and issued once they have', async () => {
    const refused = await issue(ANNA);
    expect(refused.status, JSON.stringify(refused.body)).toBe(409);
    expect(refused.body.error).toBe('conditions_not_accepted');
    expect(documented('/api/people/{personId}/links', 'post', '409', refused.body)).toBe(true);
    expect(await q('SELECT id FROM person_link')).toEqual([]);

    const got = await withTenant(driver, TENANT, (db) => recordAcceptance(db, TENANT, 'pat', LEGAL_VERSIONS, 'en'));
    expect(got.kind).toBe('recorded');
    expect((await issue(ANNA)).status).toBe(201);
  });
});

/**
 * ONE LINK FOR THE WHOLE JOURNEY (ADR-0035, amended 2026-11-26; workplan 0176
 * T4, §8; the owner: *"Yes, we work with one link."*). Anna was sent an
 * address that asked and one that showed, and the first said *this link will
 * not work again* once it was used.
 */
describe('one link that asks and then shows (0176 T4)', () => {
  const DAY = 24 * 60 * 60 * 1000;
  /** The token's path segment of the one address. */
  const oneToken = (url: string) => url.slice(url.lastIndexOf('/link/') + '/link/'.length);
  const one = (body: Record<string, unknown> = {}) => issue(ANNA, { purpose: 'one', ...body });
  const daysFromNow = (iso: string) => (Date.parse(iso) - Date.now()) / DAY;

  it('is made with one choice, how long it asks, thirty days first, and its page lives ninety', async () => {
    const res = await one();
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.purpose).toBe('one');
    expect(res.body.url).toMatch(/^https:\/\/app\.example\/link\/p\.[0-9a-f-]{36}\./);
    expect(res.body.expiryDays).toBe(30);
    expect(daysFromNow(res.body.asksUntil)).toBeGreaterThan(29.9);
    expect(daysFromNow(res.body.asksUntil)).toBeLessThan(30.1);
    expect(daysFromNow(res.body.expiresAt)).toBeGreaterThan(89.9);
    expect(daysFromNow(res.body.expiresAt)).toBeLessThan(90.1);
    expect(documented('/api/people/{personId}/links', 'post', '201', res.body), JSON.stringify(res.body)).toBe(true);

    // One row, a page with an ask date, and nothing else.
    const rows = await q('SELECT person_id, purpose, created_by, asks_until IS NOT NULL AS asks FROM person_link');
    expect(rows).toEqual([{ person_id: ANNA, purpose: 'view', created_by: 'pat', asks: true }]);

    const seven = await one({ expiryDays: 7 });
    expect(seven.status).toBe(201);
    expect(daysFromNow(seven.body.asksUntil)).toBeLessThan(7.1);
    expect(daysFromNow(seven.body.expiresAt)).toBeGreaterThan(89.9);
    // How long it asks is one of the three a link ever asked for, never the page's ninety.
    expect((await one({ expiryDays: 90 })).status).toBe(400);
  });

  it('is refused where a link that asks is: nothing to connect, and no other organisation’s person', async () => {
    const bram = await issue(BRAM, { purpose: 'one' });
    expect(bram.status).toBe(409);
    expect(bram.body.error).toBe('nothing_to_grant');
    expect((await issue(THEIR_PERSON, { purpose: 'one' })).status).toBe(404);
    expect(await q('SELECT id FROM person_link')).toEqual([]);
  });

  it('says in the member’s list that it is the one link, and until when it asks', async () => {
    const made = await one();
    const listed = await request(app).get(`/api/people/${ANNA}/links`);
    expect(listed.status).toBe(200);
    expect(documented('/api/people/{personId}/links', 'get', '200', listed.body), JSON.stringify(listed.body)).toBe(true);
    expect(listed.body.links).toHaveLength(1);
    expect(listed.body.links[0]).toMatchObject({ id: made.body.id, purpose: 'one', state: 'live', asksUntil: made.body.asksUntil });
    expect(JSON.stringify(listed.body)).not.toContain(oneToken(made.body.url).split('.')[2]);
  });

  it('opens the page that asks, and says until when it asks, not until when the page lives', async () => {
    const made = await one({ expiryDays: 7 });
    const token = oneToken(made.body.url);
    const page = await request(app).get(`/api/grant/${token}`);
    expect(page.status, JSON.stringify(page.body)).toBe(200);
    expect(page.body.accounts.map((a: { account: string }) => a.account)).toEqual(['anna@gmail.com', 'anna@work.example']);
    // The date beside the button is the asking's: seven days, never the page's ninety.
    expect(page.body.expiresAt).toBe(made.body.asksUntil);
    expect(page.body.oneLink).toEqual({ pageUntil: made.body.expiresAt });
    expect(documented('/api/grant/{link}', 'get', '200', page.body), JSON.stringify(page.body)).toBe(true);
  });

  it('lands each sign-in on its own address, makes no second link, and is not spent', async () => {
    const made = await one();
    const token = oneToken(made.body.url);
    const address = `https://app.example/link/${token}`;

    const first = await (await grant(token, 'anna@gmail.com')).callback();
    expect(landedOn(first)).toBe(address);
    expect(await tokenOf(CAL)).toBe(REFRESH);
    expect(await tokenOf(CONTACTS)).toBe(REFRESH);

    signsInAs = 'anna@work.example';
    const last = await (await grant(token, 'anna@work.example')).callback();
    // The last one too: the address they were sent is their page.
    expect(landedOn(last)).toBe(address);
    expect(await tokenOf(WORK_MAIL)).toBe(REFRESH);

    const rows = await q('SELECT purpose, used_at, revoked_at FROM person_link');
    expect(rows).toEqual([{ purpose: 'view', used_at: null, revoked_at: null }]);

    // It is their page, and it still answers where it asks: every account connected, none to press.
    const view = await request(app).get(`/api/view/${token}`);
    expect(view.status, JSON.stringify(view.body)).toBe(200);
    expect(view.body.kind).toBe('person');
    const page = await request(app).get(`/api/grant/${token}`);
    expect(page.status).toBe(200);
    expect(page.body.accounts.map((a: { granted: boolean }) => a.granted)).toEqual([true, true]);
    const again = await request(app).post(`/api/grant/${token}/google/authorize`).send({ account: 'anna@gmail.com' });
    expect(again.body.error).toBe('already_granted');
  });

  it('tells the person’s page whether the link still asks, and for how many accounts', async () => {
    const made = await one();
    const token = oneToken(made.body.url);
    const before = await request(app).get(`/api/view/${token}`);
    expect(before.status, JSON.stringify(before.body)).toBe(200);
    expect(before.body.asks).toEqual({ until: made.body.asksUntil, accounts: 2 });
    expect(documented('/api/view/{link}', 'get', '200', before.body), JSON.stringify(before.body)).toBe(true);

    await (await grant(token, 'anna@gmail.com')).callback();
    expect((await request(app).get(`/api/view/${token}`)).body.asks).toEqual({ until: made.body.asksUntil, accounts: 1 });
    signsInAs = 'anna@work.example';
    await (await grant(token, 'anna@work.example')).callback();
    expect((await request(app).get(`/api/view/${token}`)).body.asks).toEqual({ until: made.body.asksUntil, accounts: 0 });
  });

  it('asks nothing after its ask date, and is still the person’s page', async () => {
    const made = await one({ expiryDays: 1 });
    const token = oneToken(made.body.url);
    const started = await grant(token, 'anna@gmail.com');
    await q(`UPDATE person_link SET asks_until = now() - interval '1 minute'`);

    expect((await request(app).get(`/api/grant/${token}`)).status).toBe(401);
    // A press that names an account never connected says the date has passed (§8.4's second part).
    const press = await request(app).post(`/api/grant/${token}/google/authorize`).send({ account: 'anna@gmail.com' });
    expect(press.status).toBe(409);
    expect(press.body.error).toBe('ask_date_passed');
    // A sign-in begun before the date and ended after it stores nothing.
    const late = await started.callback();
    expect(late.status).not.toBe(303);
    expect(await tokenOf(CAL)).toBeNull();

    const view = await request(app).get(`/api/view/${token}`);
    expect(view.status, JSON.stringify(view.body)).toBe(200);
    expect(view.body).not.toHaveProperty('asks');
  });

  // §8.4 (D4): the person's own stop is never undone by a page that asks by
  // itself. Their link holds back for that account; a member's new link is a
  // member's act, and asks for it again.
  it('asks nothing for an account they stopped themselves, until a member makes a new link', async () => {
    const made = await one();
    const token = oneToken(made.body.url);
    await (await grant(token, 'anna@gmail.com')).callback();
    const held = (await request(app).get(`/api/view/${token}`)).body.accounts.find(
      (a: { grant: { state: string } }) => a.grant.state === 'granted',
    );
    const stop = await request(app).post(`/api/view/${token}/withdraw`).send({ account: held.ref });
    expect(stop.status, JSON.stringify(stop.body)).toBe(200);
    expect(await tokenOf(CAL)).toBeNull();

    // Their page counts the account never connected, and not the one they stopped.
    expect((await request(app).get(`/api/view/${token}`)).body.asks).toEqual({ until: made.body.asksUntil, accounts: 1 });
    // The page that asks lists it without a button, and says why.
    const page = await request(app).get(`/api/grant/${token}`);
    expect(page.status, JSON.stringify(page.body)).toBe(200);
    const stopped = page.body.accounts.find((a: { account: string }) => a.account === 'anna@gmail.com');
    expect(stopped).toMatchObject({ granted: false, again: false, stopped: true });
    expect(stopped.notReady.reason).toBe(
      'You stopped the copying for this account. This page asks nothing for it. Want to continue later? Ask the person who sent you the link.',
    );
    expect(stopped.notReady.reasonNl).toBe(
      'U heeft het kopiëren voor dit account gestopt. Deze pagina vraagt er niets meer voor. Later toch verder? Vraag het de persoon die u de link stuurde.',
    );
    expect(documented('/api/grant/{link}', 'get', '200', page.body), JSON.stringify(page.body)).toBe(true);
    const other = page.body.accounts.find((a: { account: string }) => a.account === 'anna@work.example');
    expect(other).toMatchObject({ granted: false, notReady: null });
    expect(other).not.toHaveProperty('stopped');
    // A press that names it is refused, and stores nothing.
    const press = await request(app).post(`/api/grant/${token}/google/authorize`).send({ account: 'anna@gmail.com' });
    expect(press.status, JSON.stringify(press.body)).toBe(409);
    expect(press.body.error).toBe('stopped_by_you');
    expect(await tokenOf(CAL)).toBeNull();

    // A member's new link asks for it again, and says so to the member.
    const next = await one();
    expect(next.status, JSON.stringify(next.body)).toBe(201);
    expect(next.body).toMatchObject({ asksAgain: false, asksAfterAStop: true });
    expect(documented('/api/people/{personId}/links', 'post', '201', next.body), JSON.stringify(next.body)).toBe(true);
    const nextToken = oneToken(next.body.url);
    const asked = (await request(app).get(`/api/grant/${nextToken}`)).body.accounts.find(
      (a: { account: string }) => a.account === 'anna@gmail.com',
    );
    expect(asked).toMatchObject({ granted: false, notReady: null });
    expect(asked).not.toHaveProperty('stopped');
    expect((await request(app).get(`/api/view/${nextToken}`)).body.asks.accounts).toBe(2);
    await (await grant(nextToken, 'anna@gmail.com')).callback();
    expect(await tokenOf(CAL)).toBe(REFRESH);
    // Connected again, the stop is over, on the first link too.
    expect((await request(app).get(`/api/view/${token}`)).body.asks.accounts).toBe(1);
    const first = (await request(app).get(`/api/grant/${token}`)).body.accounts.find(
      (a: { account: string }) => a.account === 'anna@gmail.com',
    );
    expect(first).toMatchObject({ granted: true, again: false });
    expect(first).not.toHaveProperty('stopped');
  });

  it('says it to a person addressed with je in their own words', async () => {
    const made = await one({ voice: 'nl-je' });
    const token = oneToken(made.body.url);
    await (await grant(token, 'anna@gmail.com')).callback();
    const held = (await request(app).get(`/api/view/${token}`)).body.accounts.find(
      (a: { grant: { state: string } }) => a.grant.state === 'granted',
    );
    await request(app).post(`/api/view/${token}/withdraw`).send({ account: held.ref });
    const page = await request(app).get(`/api/grant/${token}`);
    const stopped = page.body.accounts.find((a: { account: string }) => a.account === 'anna@gmail.com');
    expect(stopped.notReady.reasonNl).toBe(
      'Je hebt het kopiëren voor dit account gestopt. Deze pagina vraagt er niets meer voor. Later toch verder? Vraag het de persoon die je de link stuurde.',
    );
  });

  it('leaves a grant link sent before asking as it did: it lists an account they stopped with its button', async () => {
    const old = await issue(ANNA);
    const oldToken = tokenIn(old.body.url);
    const made = await one();
    const token = oneToken(made.body.url);
    await (await grant(token, 'anna@gmail.com')).callback();
    const held = (await request(app).get(`/api/view/${token}`)).body.accounts.find(
      (a: { grant: { state: string } }) => a.grant.state === 'granted',
    );
    await request(app).post(`/api/view/${token}/withdraw`).send({ account: held.ref });
    const page = await request(app).get(`/api/grant/${oldToken}`);
    const account = page.body.accounts.find((a: { account: string }) => a.account === 'anna@gmail.com');
    expect(account).toMatchObject({ granted: false, notReady: null });
    expect(account).not.toHaveProperty('stopped');
  });

  it('refuses both halves once the member revoked it', async () => {
    const made = await one();
    const token = oneToken(made.body.url);
    expect((await request(app).delete(`/api/people/${ANNA}/links/${made.body.id}`)).body).toEqual({ revoked: true });
    expect((await request(app).get(`/api/grant/${token}`)).status).toBe(401);
    expect((await request(app).get(`/api/view/${token}`)).status).toBe(401);
  });

  it('leaves a link sent before as it was: a grant link asks at its own address and is spent, a page asks nothing', async () => {
    const asks = await issue(ANNA);
    expect(asks.body.url).toMatch(/\/grant\/p\./);
    expect(asks.body).not.toHaveProperty('asksUntil');
    const page = await request(app).get(`/api/grant/${tokenIn(asks.body.url)}`);
    expect(page.body).not.toHaveProperty('oneLink');

    const shows = await issue(ANNA, { purpose: 'view' });
    const viewToken = shows.body.url.slice(shows.body.url.lastIndexOf('/view/') + '/view/'.length);
    expect((await request(app).get(`/api/grant/${viewToken}`)).status).toBe(401);
    const view = await request(app).get(`/api/view/${viewToken}`);
    expect(view.status).toBe(200);
    expect(view.body).not.toHaveProperty('asks');
  });
});

/**
 * ASKING AGAIN, ON THE SAME LINK (workplan 0176 T4, §8.4; D4, the owner's
 * answer (a)). During the Alpha a Google connection stops after about seven
 * days. The person's own link then offers the same steps again for that
 * account, and nobody has to make or send anything.
 */
describe('the one link asks again by itself when a connection stopped by itself (0176 §8.4)', () => {
  const oneToken = (url: string) => url.slice(url.lastIndexOf('/link/') + '/link/'.length);
  const one = (body: Record<string, unknown> = {}) => issue(ANNA, { purpose: 'one', ...body });
  const accountOn = async (token: string, address: string) =>
    ((await request(app).get(`/api/grant/${token}`)).body.accounts ?? []).find(
      (a: { account: string }) => a.account === address,
    );
  /** A pass of this migration failed because the sign-in ended, on the side it names. */
  const signInEnded = (mappingId: string, side: 'source' | 'target' | null = 'source', at = `now() + interval '1 second'`) =>
    q(
      `INSERT INTO migration_status (id, tenant_id, mapping_id, domain, state, last_error, last_error_category, updated_at, failed_side)
       VALUES (gen_random_uuid(), $1, $2, 'calendar', 'failed', 'invalid_grant', 'auth_expired', ${at}, $3)`,
      [TENANT, mappingId, side],
    );
  /** What a pass over this migration's calendars writes, by the store it writes it with. */
  const aPass = (mappingId: string, writes: (store: PgMigrationStatusStore, on: readonly [TenantId, MappingId, 'calendar']) => Promise<void>) =>
    withTenant(driver, TENANT, (db) =>
      writes(new PgMigrationStatusStore(db), [TENANT as TenantId, mappingId as MappingId, 'calendar']),
    );
  /** Anna connected both accounts through her link. */
  async function bothConnected(body: Record<string, unknown> = {}) {
    const made = await one(body);
    const token = oneToken(made.body.url);
    await (await grant(token, 'anna@gmail.com')).callback();
    signsInAs = 'anna@work.example';
    await (await grant(token, 'anna@work.example')).callback();
    signsInAs = 'anna@gmail.com';
    return { made, token };
  }

  beforeEach(async () => {
    await q('DELETE FROM migration_status');
  });

  it('asks for the account whose sign-in ended, for no other, and stops asking once it is connected again', async () => {
    const { made, token } = await bothConnected();
    expect((await request(app).get(`/api/view/${token}`)).body.asks).toEqual({ until: made.body.asksUntil, accounts: 0 });

    await signInEnded(CAL);
    const view = await request(app).get(`/api/view/${token}`);
    expect(view.body.asks).toEqual({ until: made.body.asksUntil, accounts: 1, again: 1 });
    expect(documented('/api/view/{link}', 'get', '200', view.body), JSON.stringify(view.body)).toBe(true);
    const page = await request(app).get(`/api/grant/${token}`);
    expect(documented('/api/grant/{link}', 'get', '200', page.body), JSON.stringify(page.body)).toBe(true);
    expect(await accountOn(token, 'anna@gmail.com')).toMatchObject({ granted: true, again: true, ended: true, notReady: null });
    const work = await accountOn(token, 'anna@work.example');
    expect(work).toMatchObject({ granted: true, again: false });
    expect(work).not.toHaveProperty('ended');
    // The one that still works cannot be pressed.
    signsInAs = 'anna@work.example';
    const other = await request(app).post(`/api/grant/${token}/google/authorize`).send({ account: 'anna@work.example' });
    expect(other.body.error).toBe('already_granted');
    signsInAs = 'anna@gmail.com';

    // Connected again through the same link: what the pass had said goes with it.
    await q('UPDATE mailbox_mapping SET source_secret_ref = NULL WHERE id = $1', [CAL]);
    const again = await (await grant(token, 'anna@gmail.com')).callback();
    expect(again.status).toBe(303);
    expect(await tokenOf(CAL)).toBe(REFRESH);
    expect((await request(app).get(`/api/view/${token}`)).body.asks).toEqual({ until: made.body.asksUntil, accounts: 0 });
    expect(await accountOn(token, 'anna@gmail.com')).toMatchObject({ granted: true, again: false });
  });

  // A pass that begins keeps the failure before it and renews the row's time,
  // so it read as newer than the sign-in it was older than (the nightly run,
  // 2026-12-30). A large first copy is passes of an hour each, for days.
  it('does not ask again while the first passes with the new sign-in run, and does when one of them is refused', async () => {
    const { token } = await bothConnected();
    const asked = async () => (await request(app).get(`/api/view/${token}`)).body.asks.accounts;
    const refused = () => aPass(CAL, (store, on) => store.markFailed(...on, 'invalid_grant', 'source', undefined, 'auth_expired'));
    await aPass(CAL, async (store, on) => {
      await store.initDomainStatus(...on);
      await store.markInProgress(...on);
    });
    await refused();
    expect(await asked()).toBe(1);

    expect((await (await grant(token, 'anna@gmail.com')).callback()).status).toBe(303);
    await aPass(CAL, (store, on) => store.markInProgress(...on));
    expect(await asked(), 'the first pass with the new sign-in runs').toBe(0);
    expect(await accountOn(token, 'anna@gmail.com')).toMatchObject({ granted: true, again: false });
    // It stops at its deadline, and the next one begins.
    await aPass(CAL, (store, on) => store.forgetTheLastFailure(...on));
    await aPass(CAL, (store, on) => store.markInProgress(...on));
    expect(await asked()).toBe(0);

    await refused();
    expect(await asked()).toBe(1);
  });

  it('goes on asking for it for as long as the page lives, and shows no other account then', async () => {
    const { token } = await bothConnected({ expiryDays: 1 });
    await q(`UPDATE person_link SET asks_until = now() - interval '1 minute'`);
    // Nothing ended: past its ask date the door that asks refuses, as before.
    expect((await request(app).get(`/api/grant/${token}`)).status).toBe(401);
    expect((await request(app).get(`/api/view/${token}`)).body).not.toHaveProperty('asks');

    await signInEnded(CAL);
    const view = await request(app).get(`/api/view/${token}`);
    expect(view.body.asks).toMatchObject({ accounts: 1, again: 1 });
    const page = await request(app).get(`/api/grant/${token}`);
    expect(page.status, JSON.stringify(page.body)).toBe(200);
    // An address is shown only while it is asked for.
    expect(page.body.accounts.map((a: { account: string }) => a.account)).toEqual(['anna@gmail.com']);
    signsInAs = 'anna@work.example';
    const other = await request(app).post(`/api/grant/${token}/google/authorize`).send({ account: 'anna@work.example' });
    expect(other.status).toBe(409);
    signsInAs = 'anna@gmail.com';
    const again = await (await grant(token, 'anna@gmail.com')).callback();
    expect(again.status).toBe(303);
  });

  it('asks for nothing that was never connected once the ask date has passed, whatever else ended', async () => {
    const made = await one({ expiryDays: 1 });
    const token = oneToken(made.body.url);
    await (await grant(token, 'anna@gmail.com')).callback();
    await q(`UPDATE person_link SET asks_until = now() - interval '1 minute'`);
    await signInEnded(CAL);
    const page = await request(app).get(`/api/grant/${token}`);
    expect(page.body.accounts.map((a: { account: string }) => a.account)).toEqual(['anna@gmail.com']);
    signsInAs = 'anna@work.example';
    const never = await request(app).post(`/api/grant/${token}/google/authorize`).send({ account: 'anna@work.example' });
    expect(never.status).toBe(409);
    expect(never.body.error).toBe('ask_date_passed');
    expect(await tokenOf(WORK_MAIL)).toBeNull();
  });

  it('does not ask when the pass named the other side, or could not tell the side', async () => {
    const { token } = await bothConnected();
    await signInEnded(CAL, 'target');
    await signInEnded(CONTACTS, null);
    expect((await request(app).get(`/api/view/${token}`)).body.asks.accounts).toBe(0);
    expect(await accountOn(token, 'anna@gmail.com')).toMatchObject({ granted: true, again: false });
  });

  it('does not ask for a failure older than the sign-in that stands', async () => {
    const { token } = await bothConnected();
    await signInEnded(CAL, 'source', `now() - interval '1 hour'`);
    expect((await request(app).get(`/api/view/${token}`)).body.asks.accounts).toBe(0);
  });

  it('leaves a person’s own stop alone: stopped is not ended', async () => {
    const { token } = await bothConnected();
    await signInEnded(CAL);
    const held = (await request(app).get(`/api/view/${token}`)).body.accounts.find(
      (a: { grant: { state: string } }) => a.grant.state === 'granted',
    );
    await request(app).post(`/api/view/${token}/withdraw`).send({ account: held.ref });
    const stopped = (await request(app).get(`/api/grant/${token}`)).body.accounts.filter((a: { stopped?: boolean }) => a.stopped);
    expect(stopped).toHaveLength(1);
    expect(stopped[0]).not.toHaveProperty('ended');
    expect((await request(app).get(`/api/view/${token}`)).body.asks.accounts).toBe(0);
  });

  it('leaves a grant link sent before as it was: it asks nothing of a connected account by itself', async () => {
    const old = await issue(ANNA);
    const oldToken = tokenIn(old.body.url);
    await (await grant(oldToken, 'anna@gmail.com')).callback();
    await signInEnded(CAL);
    const account = (await request(app).get(`/api/grant/${oldToken}`)).body.accounts.find(
      (a: { account: string }) => a.account === 'anna@gmail.com',
    );
    expect(account).toMatchObject({ granted: true, again: false });
    expect(account).not.toHaveProperty('ended');
  });

  it('made while every account is connected, a new one link asks nothing: what ended is asked by itself', async () => {
    await bothConnected();
    const next = await one();
    expect(next.status, JSON.stringify(next.body)).toBe(201);
    expect(next.body.asksAgain).toBe(false);
    const nextToken = oneToken(next.body.url);
    expect((await request(app).get(`/api/view/${nextToken}`)).body.asks.accounts).toBe(0);
    await signInEnded(CAL);
    expect((await request(app).get(`/api/view/${nextToken}`)).body.asks).toMatchObject({ accounts: 1, again: 1 });
  });
});

/**
 * A MEMBER ASKS AGAIN, ON THE SAME LINK (workplan 0176 T4, §8.4, the second
 * half of D4 (a)): after the person's own stop the page asks nothing, and a
 * member's press opens the asking on the same link for thirty days. And a
 * member can extend the page's date; a link never extends itself (§8.2).
 */
describe('a member asks again on the same link, and extends its page (0176 §8.4, §8.2)', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const oneToken = (url: string) => url.slice(url.lastIndexOf('/link/') + '/link/'.length);
  const one = (body: Record<string, unknown> = {}) => issue(ANNA, { purpose: 'one', ...body });
  const askAgain = (linkId: string, person = ANNA) => request(app).post(`/api/people/${person}/links/${linkId}/ask-again`);
  const extend = (linkId: string, person = ANNA) => request(app).post(`/api/people/${person}/links/${linkId}/extend`);
  const daysFromNow = (iso: string) => (Date.parse(iso) - Date.now()) / DAY;
  /** Anna connected her Google account and then stopped it herself. */
  async function stoppedOne(body: Record<string, unknown> = {}) {
    const made = await one(body);
    const token = oneToken(made.body.url);
    await (await grant(token, 'anna@gmail.com')).callback();
    const held = (await request(app).get(`/api/view/${token}`)).body.accounts.find(
      (a: { grant: { state: string } }) => a.grant.state === 'granted',
    );
    await request(app).post(`/api/view/${token}/withdraw`).send({ account: held.ref });
    return { made, token };
  }

  beforeEach(async () => {
    await q('DELETE FROM migration_status');
  });

  it('opens the asking for thirty days: for the account they stopped, and for one never connected', async () => {
    const { made, token } = await stoppedOne({ expiryDays: 1 });
    await q(`UPDATE person_link SET asks_until = now() - interval '1 minute'`);
    expect((await request(app).get(`/api/view/${token}`)).body).not.toHaveProperty('asks');

    const pressed = await askAgain(made.body.id);
    expect(pressed.status, JSON.stringify(pressed.body)).toBe(200);
    expect(documented('/api/people/{personId}/links/{linkId}/ask-again', 'post', '200', pressed.body), JSON.stringify(pressed.body)).toBe(true);
    expect(daysFromNow(pressed.body.asksUntil)).toBeGreaterThan(29.9);
    expect(daysFromNow(pressed.body.asksUntil)).toBeLessThan(30.1);
    expect(pressed.body.asks).toBe(2);
    // The page's own end is not brought forward.
    expect(pressed.body.expiresAt).toBe(made.body.expiresAt);

    expect((await request(app).get(`/api/view/${token}`)).body.asks).toMatchObject({ until: pressed.body.asksUntil, accounts: 2 });
    const page = await request(app).get(`/api/grant/${token}`);
    const gmail = page.body.accounts.find((a: { account: string }) => a.account === 'anna@gmail.com');
    expect(gmail).toMatchObject({ granted: false, notReady: null });
    expect(gmail).not.toHaveProperty('stopped');
    // And it works: the same link, the same account.
    const again = await (await grant(token, 'anna@gmail.com')).callback();
    expect(again.status).toBe(303);
    expect(await tokenOf(CAL)).toBe(REFRESH);
    // The list says the new date.
    const listed = await request(app).get(`/api/people/${ANNA}/links`);
    expect(listed.body.links[0]).toMatchObject({ id: made.body.id, purpose: 'one', asksUntil: pressed.body.asksUntil });
  });

  it('takes the page along when it would end before the thirty days are over', async () => {
    const { made } = await stoppedOne();
    await q(`UPDATE person_link SET asks_until = now() + interval '1 day', expires_at = now() + interval '10 days'`);
    const pressed = await askAgain(made.body.id);
    expect(pressed.status, JSON.stringify(pressed.body)).toBe(200);
    expect(pressed.body.expiresAt).toBe(pressed.body.asksUntil);
    expect(daysFromNow(pressed.body.expiresAt)).toBeGreaterThan(29.9);
  });

  it('does not ask for an account that is connected, while another still waits', async () => {
    const made = await one();
    const token = oneToken(made.body.url);
    await (await grant(token, 'anna@gmail.com')).callback();
    const pressed = await askAgain(made.body.id);
    expect(pressed.status).toBe(200);
    expect(pressed.body.asks).toBe(1);
    expect(pressed.body).not.toHaveProperty('asksEachAgain');
    const again = await request(app).post(`/api/grant/${token}/google/authorize`).send({ account: 'anna@gmail.com' });
    expect(again.body.error).toBe('already_granted');
  });

  // Managed migration 0036's rule, moved from making a link to this press: a
  // connection can stop working while its token is still held, and the
  // server has not seen it fail yet.
  it('asks for each again when every account is connected, and says so', async () => {
    const made = await one();
    const token = oneToken(made.body.url);
    await (await grant(token, 'anna@gmail.com')).callback();
    signsInAs = 'anna@work.example';
    await (await grant(token, 'anna@work.example')).callback();
    signsInAs = 'anna@gmail.com';
    expect((await request(app).get(`/api/view/${token}`)).body.asks.accounts).toBe(0);

    const pressed = await askAgain(made.body.id);
    expect(pressed.status, JSON.stringify(pressed.body)).toBe(200);
    expect(pressed.body).toMatchObject({ asks: 2, asksEachAgain: true });
    expect(documented('/api/people/{personId}/links/{linkId}/ask-again', 'post', '200', pressed.body), JSON.stringify(pressed.body)).toBe(true);
    expect((await request(app).get(`/api/view/${token}`)).body.asks).toMatchObject({ accounts: 2, again: 2 });
    const page = await request(app).get(`/api/grant/${token}`);
    expect(page.body.accounts.map((a: { again: boolean }) => a.again)).toEqual([true, true]);
    // Connected through it again, each stops being asked.
    await (await grant(token, 'anna@gmail.com')).callback();
    expect((await request(app).get(`/api/view/${token}`)).body.asks).toMatchObject({ accounts: 1, again: 1 });
  });

  it('is an owner’s or an admin’s, for a live one link of that person, in this organisation', async () => {
    const { made } = await stoppedOne();
    caller = { tenantId: TENANT, userId: 'vic', userRole: 'viewer' };
    expect((await askAgain(made.body.id)).status).toBe(403);
    expect((await extend(made.body.id)).status).toBe(403);
    caller = { tenantId: TENANT, userId: 'pat', userRole: 'owner' };
    // Another person's page has no such link, and neither has another organisation's person.
    expect((await askAgain(made.body.id, BRAM)).status).toBe(404);
    expect((await askAgain(made.body.id, THEIR_PERSON)).status).toBe(404);
    expect((await askAgain('not-an-id')).status).toBe(404);
    // A grant link and a progress link sent before are not links that ask again.
    const old = await issue(ANNA);
    const page = await issue(ANNA, { purpose: 'view' });
    for (const id of [old.body.id, page.body.id]) {
      const refused = await askAgain(id);
      expect(refused.status, JSON.stringify(refused.body)).toBe(409);
      expect(refused.body.error).toBe('not_the_one_link');
    }
    // Revoked, it is no link at all.
    await request(app).delete(`/api/people/${ANNA}/links/${made.body.id}`);
    expect((await askAgain(made.body.id)).status).toBe(404);
    expect((await extend(made.body.id)).status).toBe(404);
  });

  it('waits until the texts are accepted, as making a link that asks does (0139 T3)', async () => {
    const had = process.env.OWNPACE_STAGE;
    process.env.OWNPACE_STAGE = 'alpha';
    try {
      const got = await withTenant(driver, TENANT, (db) => recordAcceptance(db, TENANT, 'pat', LEGAL_VERSIONS, 'en'));
      expect(got.kind).toBe('recorded');
      const { made } = await stoppedOne();
      const before = await q('SELECT asks_until FROM person_link WHERE id = $1', [made.body.id]);
      await q(`DELETE FROM legal_acceptance WHERE tenant_id = $1`, [TENANT]);
      const refused = await askAgain(made.body.id);
      expect(refused.status, JSON.stringify(refused.body)).toBe(409);
      expect(refused.body.error).toBe('conditions_not_accepted');
      expect(await q('SELECT asks_until FROM person_link WHERE id = $1', [made.body.id])).toEqual(before);
      // Extending a page asks nobody for anything, and is not held to it.
      expect((await extend(made.body.id)).status).toBe(200);
    } finally {
      if (had === undefined) delete process.env.OWNPACE_STAGE;
      else process.env.OWNPACE_STAGE = had;
    }
  });

  it('extends the page to ninety days from now, and never brings its end forward', async () => {
    const made = await one();
    await q(`UPDATE person_link SET expires_at = now() + interval '40 days'`);
    const longer = await extend(made.body.id);
    expect(longer.status, JSON.stringify(longer.body)).toBe(200);
    expect(documented('/api/people/{personId}/links/{linkId}/extend', 'post', '200', longer.body), JSON.stringify(longer.body)).toBe(true);
    expect(daysFromNow(longer.body.expiresAt)).toBeGreaterThan(89.9);
    expect(daysFromNow(longer.body.expiresAt)).toBeLessThan(90.1);
    // Until when it asks is another question, and is left alone.
    expect(longer.body.asksUntil).toBe(made.body.asksUntil);

    await q(`UPDATE person_link SET expires_at = now() + interval '120 days'`);
    const [before] = await q('SELECT expires_at FROM person_link WHERE id = $1', [made.body.id]);
    const kept = await extend(made.body.id);
    expect(kept.status).toBe(200);
    expect(new Date(kept.body.expiresAt).toISOString()).toBe((before!.expires_at as Date).toISOString());
  });
});
