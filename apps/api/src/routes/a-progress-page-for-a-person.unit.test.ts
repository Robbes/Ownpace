// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PERSON'S PROGRESS PAGE (ADR-0035, amended 2026-09-29; workplan 0153 T5 (b),
 * slice 3).
 *
 * Anna has four migrations: their Google account's calendar to one destination
 * and its contacts to another, their work Gmail, and an old IMAP mailbox. One
 * progress link:
 *
 *  - is where the last sign-in through their grant link lands (workplan 0189
 *    T15, F24), and the owner can issue one too; a sign-in with an account
 *    left on the link lands back on the link;
 *  - opens every migration of theirs with the counts and states a migration's
 *    own page shows, grouped by the Google account each reads under an opaque
 *    ref, with no migration id, no address and no host; the one address on it
 *    is the new address of their own address change (0168 §4.4), never its
 *    old one, which is their account's;
 *  - takes a grant back per account: each token that account's migrations
 *    hold is revoked at Google once, and cleared from each of them, and only
 *    them, with an audit row each, whatever Google answered;
 *  - takes nothing when the page it was pressed on is stale, and says so;
 *  - is not a grant link, and a grant link is not it;
 *  - answers as often as it is asked, where the callback that led to it
 *    answers once (workplan 0189 T15, F24): it says the thanks for an hour
 *    and what the provider recorded for as long as the grant stands, both
 *    from what is kept with the grant, and neither once it is taken back.
 *
 * PGlite as `app_user`, both chains. Google's token and revoke endpoints are
 * the one thing stubbed. The names are invented.
 */

process.env.SECRET_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { join } from 'node:path';
import { addAddressChange, expiryFromDays, issueMappingLink, pgliteDriver, runMigrations, withTenant } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { linkAddressChangePerson, runManagedMigrations } from '@openmig/managed';
import { SecretStore } from '@openmig/core/secret-store';
import { specChecker } from '../__tests__/doors-that-start-work.ts';
import { landedOn } from '../__tests__/where-a-sign-in-landed.ts';

// UUID family 0153c5d2-…, unused elsewhere in the repo.
const U = (n: string) => `0153c5d2-e29b-41d4-a716-4466554430${n}`;
const TENANT = U('01');
const ACCOUNT_CONN = U('11');
const WORK_CONN = U('12');
const IMAP_CONN = U('13');
const TARGET_CONN = U('14');
const ACCOUNT_BOX = U('21');
const WORK_BOX = U('22');
const IMAP_BOX = U('23');
const T1_BOX = U('24');
const T2_BOX = U('25');
const CAL = U('31');
const CONTACTS = U('32');
const WORK_MAIL = U('33');
const OLD_MAIL = U('34');
const ANNA = U('41');

const DEPLOYMENT_CLIENT_ID = 'deployment.apps.googleusercontent.com';
const WORK_CLIENT_ID = 'work.apps.googleusercontent.com';
const REFRESH = '1//a-granted-refresh-token';
const REVOKE = 'https://oauth2.googleapis.com/revoke';

const CHECKER = specChecker(join(import.meta.dirname, '..', '..', 'docs', 'openapi.yaml'));
function documented(spec: string, method: 'get' | 'post', status: string, body: unknown): boolean {
  const { schema } = CHECKER.responseSchema({ name: spec, path: spec, spec, method, accepted: 200 } as never, status);
  return CHECKER.satisfies(schema, body);
}

let driver: LedgerDriver;
const caller = { tenantId: TENANT, userId: 'pat', userRole: 'owner' };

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
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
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

const app = express();
app.use(express.json());
app.use('/api/people', peopleRoutes);
app.use('/api/grant', grantRoutes);
app.use('/api/view', viewRoutes);
app.use('/api/migrations', googleOauthRoutes);

function idTokenFor(email: string, aud: string): string {
  const part = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const claims = { iss: 'https://accounts.google.com', aud, sub: '1', email, email_verified: true };
  return `${part({ alg: 'RS256' })}.${part(claims)}.sig`;
}

let signsInAs = 'anna@gmail.com';
let askedScope = '';
/** What Google's answer carries beside what was asked: a permission this account had already given the same app. */
let alsoRecorded = '';
let askedClient = DEPLOYMENT_CLIENT_ID;
/** What Google's revoke endpoint answers, per test, and every call it received. */
let revokeStatus = 200;
let revoked: string[] = [];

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

const issue = (body: Record<string, unknown> = {}) => request(app).post(`/api/people/${ANNA}/links`).send(body);
const tokenAfter = (url: string, page: 'grant' | 'view') => url.slice(url.lastIndexOf(`/${page}/`) + page.length + 2);

/**
 * Grant one account through a fresh or given grant link, and answer where it
 * landed (workplan 0189 T15, F24): back on the link while an account is left
 * on it, else on the person's own page.
 */
async function grantAs(account: string, token?: string) {
  const link = token ?? tokenAfter((await issue()).body.url, 'grant');
  signsInAs = account;
  const started = await request(app).post(`/api/grant/${link}/google/authorize`).send({ account });
  expect(started.status, JSON.stringify(started.body)).toBe(200);
  const url = new URL(started.body.url);
  askedScope = url.searchParams.get('scope')!;
  askedClient = url.searchParams.get('client_id')!;
  const ended = await request(app)
    .get('/api/migrations/google/callback')
    .query({ state: url.searchParams.get('state')!, code: 'c' });
  return { link, ended, landed: landedOn(ended) };
}

/** A progress link the owner issues, and the page it opens. */
async function progressPage() {
  const issued = await issue({ purpose: 'view' });
  expect(issued.status, JSON.stringify(issued.body)).toBe(201);
  const token = tokenAfter(issued.body.url, 'view');
  const page = await request(app).get(`/api/view/${token}`);
  expect(page.status, JSON.stringify(page.body)).toBe(200);
  return { token, page: page.body as import('@openmig/shared').PersonView };
}

beforeAll(async () => {
  process.env.API_URL = 'https://api.example';
  process.env.WEB_URL = 'https://app.example';
  process.env.GOOGLE_OAUTH_CLIENT_ID = DEPLOYMENT_CLIENT_ID;
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'not-a-real-deployment-secret';
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });

  vi.stubGlobal('fetch', async (url: string | URL, init?: { body?: unknown }) => {
    if (String(url) === REVOKE) {
      revoked.push(String(init?.body ?? ''));
      return new Response(revokeStatus === 200 ? '' : 'unavailable', { status: revokeStatus });
    }
    return new Response(
      JSON.stringify({
        refresh_token: REFRESH,
        scope: `${askedScope}${alsoRecorded}`,
        id_token: idTokenFor(signsInAs, askedClient),
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  });

  const workCreds = JSON.stringify(
    SecretStore.encryptCredentials({
      username: 'anna@work.example',
      clientId: WORK_CLIENT_ID,
      clientSecret: 'not-a-real-work-secret',
    }).encrypted,
  );
  await q('INSERT INTO tenant (id, name) VALUES ($1, $2)', [TENANT, 'Acme Legal']);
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
  await q(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1,$2,'Anna')`, [ANNA, TENANT]);
  for (const m of [CAL, CONTACTS, WORK_MAIL, OLD_MAIL]) {
    await q('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [m, ANNA, TENANT]);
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
  signsInAs = 'anna@gmail.com';
  revokeStatus = 200;
  revoked = [];
  await q('DELETE FROM person_link');
  await q('DELETE FROM mapping_link');
  await q(
    `UPDATE mailbox_mapping SET source_secret_ref = NULL, source_grant_permission = NULL, source_granted_at = NULL,
            grant_withdrawn_at = NULL, status = 'paused'`,
  );
  alsoRecorded = '';
  await q('DELETE FROM path_lifecycle');
  await q('DELETE FROM audit_log');
  enqueued.length = 0;
});

describe('a person’s progress page', () => {
  it('shows every migration of theirs, grouped by the Google account each reads, and nothing that names anything', async () => {
    // Anna's own address change, from the account a migration reads to a new
    // one (0168 §4.4): the page may say the new address, and nothing else.
    await withTenant(driver, TENANT, async (db) => {
      const w = await addAddressChange(db, TENANT, {
        oldAddress: 'anna@gmail.com',
        newAddress: 'a.new@example.org',
        confirm: false,
        by: 'pat',
      });
      if (!w.ok) throw new Error(w.refusal.message);
      await linkAddressChangePerson(db, TENANT, w.row.oldKey, ANNA);
    });
    const { page } = await progressPage().finally(() => q('DELETE FROM address_change WHERE tenant_id = $1', [TENANT]));
    expect((page as unknown as { addressChanges: unknown }).addressChanges).toEqual([
      { ref: expect.stringMatching(/^[0-9a-f]{32}$/), newAddress: 'a.new@example.org', state: 'proposed' },
    ]);
    expect(page.kind).toBe('person');
    expect(page.organisation).toBe('Acme Legal');
    expect(page.migrations.map((m) => [m.from, m.to, m.state, m.started])).toEqual([
      ['google', 'nextcloud', 'paused', false],
      ['google', 'nextcloud', 'paused', false],
      ['gmail', 'nextcloud', 'paused', false],
      ['imap', 'nextcloud', 'paused', false],
    ]);
    const [cal, contacts, work, old] = page.migrations;
    expect(cal!.account).toMatch(/^[0-9a-f]{32}$/);
    expect(contacts!.account).toBe(cal!.account);
    expect(work!.account).not.toBe(cal!.account);
    // An IMAP mailbox's address is not a Google account, whatever it looks like.
    expect(old!.account).toBeNull();
    expect(page.accounts.map((a) => a.grant.state)).toEqual(['none', 'none']);

    const said = JSON.stringify(page);
    for (const secret of [CAL, CONTACTS, WORK_MAIL, OLD_MAIL, TENANT, ANNA, 'anna@', 'cloud.example.org', 'imap.old']) {
      expect(said).not.toContain(secret);
    }
    // The one address on the page is the new one.
    expect(said.match(/[^"\s]+@[^"\s]+/g)).toEqual(['a.new@example.org']);
    expect(documented('/api/view/{link}', 'get', '200', page)).toBe(true);
  });

  it('is where the last sign-in through their grant link lands, and shows each account granted', async () => {
    const { link } = await grantAs('anna@gmail.com');
    const { landed } = await grantAs('anna@work.example', link);
    const url = /^https:\/\/app\.example\/view\/(p\.[^"'<\s]+)$/.exec(landed);
    expect(url, landed).not.toBeNull();
    // One page, made at the last sign-in: the one before it went back to the link.
    const made = await q(`SELECT created_by FROM person_link WHERE purpose = 'view'`);
    expect(made.map((r) => r.created_by)).toEqual(['granted-by-link']);

    const page = await request(app).get(`/api/view/${url![1]}`);
    expect(page.status).toBe(200);
    expect(page.body.accounts.map((a: { grant: { state: string } }) => a.grant.state)).toEqual(['granted', 'granted']);
  });

  // The owner's decisions of 2026-11-26: with the work account still to
  // connect, the ending said *this link will not work again*. It said one is
  // left and offered the way back; since workplan 0189 T15 it goes back.
  it('goes back to the link while the work account is still to connect, and the link says which was just connected', async () => {
    const { link, landed } = await grantAs('anna@gmail.com');
    expect(landed).toBe(`https://app.example/grant/${link}`);

    // The link's own page, which answers as often as it is asked: the one
    // they came back from is connected, and connected just now; the other waits.
    for (const _asked of ['first', 'again']) {
      const page = await request(app).get(`/api/grant/${link}`);
      expect(page.status).toBe(200);
      expect(
        page.body.accounts.map((a: { granted: boolean; justConnected?: boolean }) => [a.granted, a.justConnected === true]),
      ).toEqual([
        [true, true],
        [false, false],
      ]);
      expect(documented('/api/grant/{link}', 'get', '200', page.body), JSON.stringify(page.body)).toBe(true);
    }
    // No page of their own is made that nobody is shown.
    expect(await q(`SELECT id FROM person_link WHERE purpose = 'view'`)).toEqual([]);

    // The last one lands on their own page.
    const last = await grantAs('anna@work.example', link);
    expect(last.landed).toMatch(/^https:\/\/app\.example\/view\/p\./);
  });

  it('is what a migration’s link sent before hands over, once the migration is theirs (the owner, 2026-10-03)', async () => {
    // A migration's link sent before the person's replaced it is honoured
    // until it expires; the progress page it ends on is the person's, since
    // that is the page there is now.
    const old = await withTenant(driver, TENANT, (db) =>
      issueMappingLink(db, { tenantId: TENANT, mappingId: CAL, purpose: 'grant', createdBy: 'pat', expiresAt: expiryFromDays(7) }),
    );
    signsInAs = 'anna@gmail.com';
    const started = await request(app).post(`/api/grant/${old.token}/google/authorize`).send({});
    expect(started.status, JSON.stringify(started.body)).toBe(200);
    const url = new URL(started.body.url);
    askedScope = url.searchParams.get('scope')!;
    askedClient = url.searchParams.get('client_id')!;
    const ended = await request(app)
      .get('/api/migrations/google/callback')
      .query({ state: url.searchParams.get('state')!, code: 'c' });

    expect(landedOn(ended)).toMatch(/^https:\/\/app\.example\/view\/p\./);
    expect(await q(`SELECT id FROM mapping_link WHERE purpose = 'view'`)).toEqual([]);
    expect((await q(`SELECT created_by FROM person_link WHERE purpose = 'view'`)).map((r) => r.created_by)).toEqual([
      'granted-by-link',
    ]);
  });

  it('starts the migration a link sent before granted, when the person’s move was started (start when granted)', async () => {
    await q(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [OLD_MAIL]);
    const old = await withTenant(driver, TENANT, (db) =>
      issueMappingLink(db, { tenantId: TENANT, mappingId: CAL, purpose: 'grant', createdBy: 'pat', expiresAt: expiryFromDays(7) }),
    );
    const started = await request(app).post(`/api/grant/${old.token}/google/authorize`).send({});
    const url = new URL(started.body.url);
    askedScope = url.searchParams.get('scope')!;
    askedClient = url.searchParams.get('client_id')!;
    const ended = await request(app)
      .get('/api/migrations/google/callback')
      .query({ state: url.searchParams.get('state')!, code: 'c' });

    landedOn(ended);
    expect((await q('SELECT status FROM mailbox_mapping WHERE id = $1', [CAL]))[0]?.status).toBe('active');
    expect(enqueued).toEqual([CAL]);
  });

  it('is not a grant link, and a grant link is not it', async () => {
    const grantToken = tokenAfter((await issue()).body.url, 'grant');
    const { token } = await progressPage();
    expect((await request(app).get(`/api/view/${grantToken}`)).status).toBe(401);
    expect((await request(app).get(`/api/grant/${token}`)).status).toBe(401);
  });

  it('opens nothing once the owner revokes it', async () => {
    const issued = await issue({ purpose: 'view' });
    await request(app).delete(`/api/people/${ANNA}/links/${issued.body.id}`);
    expect((await request(app).get(`/api/view/${tokenAfter(issued.body.url, 'view')}`)).status).toBe(401);
  });
});

describe('a sign-in lands on a page that can be asked again (workplan 0189 T15, F24)', () => {
  const viewTokenIn = (address: string) => address.slice(address.lastIndexOf('/view/') + 6);
  const pageAt = (token: string) => request(app).get(`/api/view/${token}`);
  /** Connect both of Anna's accounts through one link; where the last one landed. */
  const connectBoth = async () => {
    const { link } = await grantAs('anna@gmail.com');
    return viewTokenIn((await grantAs('anna@work.example', link)).landed);
  };

  it('the callback asked again cannot finish anything, and the page it led to still answers', async () => {
    const { link } = await grantAs('anna@gmail.com');
    signsInAs = 'anna@work.example';
    const started = await request(app).post(`/api/grant/${link}/google/authorize`).send({ account: 'anna@work.example' });
    const url = new URL(started.body.url);
    askedScope = url.searchParams.get('scope')!;
    askedClient = url.searchParams.get('client_id')!;
    const callback = () =>
      request(app).get('/api/migrations/google/callback').query({ state: url.searchParams.get('state')!, code: 'c' });

    const token = viewTokenIn(landedOn(await callback()));

    // Pull to refresh on the old ending, or a tab the phone had dropped: the
    // callback's own address, which answers once. Nobody is left on it now.
    const again = await callback();
    expect(again.status).toBe(400);
    expect(again.text).toContain('This sign-in can no longer be finished here');

    // Where they are now answers every time, and says the same.
    const first = await pageAt(token);
    const second = await pageAt(token);
    expect([first.status, second.status]).toEqual([200, 200]);
    expect(second.body).toEqual(first.body);
    expect(first.body.justConnected).toBe(true);
    expect(documented('/api/view/{link}', 'get', '200', first.body), JSON.stringify(first.body)).toBe(true);
  });

  it('says the thanks for an hour, by what is kept with the grant and the server’s own clock', async () => {
    const token = await connectBoth();
    expect((await pageAt(token)).body.justConnected).toBe(true);

    // 59 minutes on, still. The page of an hour later says what it always says.
    await q(`UPDATE mailbox_mapping SET source_granted_at = now() - interval '59 minutes'`);
    expect((await pageAt(token)).body.justConnected).toBe(true);
    await q(`UPDATE mailbox_mapping SET source_granted_at = now() - interval '61 minutes'`);
    const later = await pageAt(token);
    expect(later.body).not.toHaveProperty('justConnected');
    expect(later.body.accounts.map((a: { grant: { state: string } }) => a.grant.state)).toEqual(['granted', 'granted']);
    expect(documented('/api/view/{link}', 'get', '200', later.body), JSON.stringify(later.body)).toBe(true);
  });

  it('a page the owner made says it too, and nothing in an address does', async () => {
    await connectBoth();
    // Another link to the same page: the thanks is the grant's, not the link's.
    const { token, page } = await progressPage();
    expect((page as { justConnected?: boolean }).justConnected).toBe(true);
    // An address is the reader's to write: asking for the thanks gets none.
    await q(`UPDATE mailbox_mapping SET source_granted_at = now() - interval '2 hours'`);
    const asked = await request(app).get(`/api/view/${token}`).query({ justConnected: 'true', connected: '1', thanks: '1' });
    expect(asked.status).toBe(200);
    expect(asked.body).not.toHaveProperty('justConnected');
  });

  it('keeps what Google recorded with each grant, and the page says it per account', async () => {
    const token = await connectBoth();
    const stored = await q('SELECT id, source_grant_permission AS permission FROM mailbox_mapping WHERE id = ANY($1::uuid[])', [
      [CAL, CONTACTS, WORK_MAIL],
    ]);
    const byId = Object.fromEntries(stored.map((r) => [r.id, r.permission]));
    // The account's two migrations hold one grant, and the word it was given.
    expect(byId[CAL]).toBe(byId[CONTACTS]);
    expect(['read-only', 'allows-changes']).toContain(byId[CAL]);
    // Gmail's scope also allows changes, and the link said so before the button.
    expect(byId[WORK_MAIL]).toBe('allows-changes');

    const page = await pageAt(token);
    expect(page.body.accounts.map((a: { grant: { permission?: string } }) => a.grant.permission)).toEqual([
      byId[CAL],
      'allows-changes',
    ]);
    // A word out of three, and nothing that names a scope or an address.
    expect(JSON.stringify(page.body)).not.toMatch(/googleapis|anna@/);
  });

  it('keeps it as widened when Google’s answer carries a permission the link did not ask for', async () => {
    // Their Google account already gave the same application its mail.
    alsoRecorded = ' https://mail.google.com/';
    const { link } = await grantAs('anna@gmail.com');
    const [cal] = await q('SELECT source_grant_permission AS permission FROM mailbox_mapping WHERE id = $1', [CAL]);
    // Asked for more than reading: said as that. Asked for reading only: said as added.
    const page = await request(app).get(`/api/grant/${link}`);
    const asksOnlyReading = page.body.accounts[0].readOnlyAtProvider === true;
    expect(cal?.permission).toBe(asksOnlyReading ? 'widened' : 'allows-changes');
  });

  it('a grant from before this was kept says nothing of it, and never read-only', async () => {
    const token = await connectBoth();
    await q('UPDATE mailbox_mapping SET source_grant_permission = NULL, source_granted_at = NULL');
    const page = await pageAt(token);
    expect(page.body.accounts.map((a: { grant: unknown }) => a.grant)).toEqual([{ state: 'granted' }, { state: 'granted' }]);
    expect(page.body).not.toHaveProperty('justConnected');
  });

  it('taking the access back empties both, for that account and no other', async () => {
    const token = await connectBoth();
    const before = await pageAt(token);
    const account = before.body.migrations[0].account as string;

    expect((await request(app).post(`/api/view/${token}/withdraw`).send({ account })).status).toBe(200);

    const kept = await q(
      'SELECT id, source_grant_permission AS permission, source_granted_at AS at FROM mailbox_mapping WHERE id = ANY($1::uuid[])',
      [[CAL, CONTACTS, WORK_MAIL]],
    );
    const byId = Object.fromEntries(kept.map((r) => [r.id, r]));
    expect([byId[CAL]!.permission, byId[CAL]!.at, byId[CONTACTS]!.permission, byId[CONTACTS]!.at]).toEqual([null, null, null, null]);
    expect(byId[WORK_MAIL]!.permission).toBe('allows-changes');
    expect(byId[WORK_MAIL]!.at).toBeInstanceOf(Date);

    const after = await pageAt(token);
    expect(after.body.accounts[0].grant).toMatchObject({ state: 'withdrawn' });
    expect(after.body.accounts[0].grant).not.toHaveProperty('permission');
    // The work account was connected within the hour, and still is.
    expect(after.body.justConnected).toBe(true);
    expect(documented('/api/view/{link}', 'get', '200', after.body), JSON.stringify(after.body)).toBe(true);
  });

  it('with nothing that stands any more, the page thanks for nothing', async () => {
    const token = await connectBoth();
    const page = await pageAt(token);
    for (const account of new Set(page.body.migrations.map((m: { account: string | null }) => m.account).filter(Boolean))) {
      // A withdrawal changes the page's refs: read it again for the next one.
      const now = await pageAt(token);
      const ref = now.body.accounts.find((a: { grant: { state: string } }) => a.grant.state === 'granted')?.ref ?? account;
      await request(app).post(`/api/view/${token}/withdraw`).send({ account: ref });
    }
    const after = await pageAt(token);
    expect(after.body.accounts.map((a: { grant: { state: string } }) => a.grant.state)).toEqual(['withdrawn', 'withdrawn']);
    expect(after.body).not.toHaveProperty('justConnected');
  });

  it('where the web address is not there to go back to, the callback’s own page says what it always said', async () => {
    // The link's page was named when the button was pressed; by the ending
    // the deployment names no web address, so nothing is followed.
    signsInAs = 'anna@gmail.com';
    const link = tokenAfter((await issue()).body.url, 'grant');
    const started = await request(app).post(`/api/grant/${link}/google/authorize`).send({ account: 'anna@gmail.com' });
    const url = new URL(started.body.url);
    askedScope = url.searchParams.get('scope')!;
    askedClient = url.searchParams.get('client_id')!;
    const had = process.env.WEB_URL;
    delete process.env.WEB_URL;
    try {
      const ended = await request(app)
        .get('/api/migrations/google/callback')
        .query({ state: url.searchParams.get('state')!, code: 'c' });
      expect(ended.status, ended.text).toBe(200);
      expect(ended.text).toContain('<h1>Thank you, this account is connected.</h1>');
      expect(ended.text).toContain('<p>There is one more.</p>');
      expect(ended.text).toContain(`<a href="https://app.example/grant/${link}"`);
      expect(ended.text).not.toContain('will not work again');
    } finally {
      process.env.WEB_URL = had;
    }
  });
});

describe('taking a grant back, per account', () => {
  it('revokes the account’s token once, clears it from both its migrations and nothing else, and says so', async () => {
    const { link } = await grantAs('anna@gmail.com');
    await grantAs('anna@work.example', link);
    const { token, page } = await progressPage();
    const account = page.migrations[0]!.account!;

    const res = await request(app).post(`/api/view/${token}/withdraw`).send({ account });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.atGoogle).toBe('revoked');
    expect(documented('/api/view/{link}/withdraw', 'post', '200', res.body)).toBe(true);
    expect(revoked).toEqual([`token=${encodeURIComponent(REFRESH)}`]);

    expect(await tokenOf(CAL)).toBeNull();
    expect(await tokenOf(CONTACTS)).toBeNull();
    expect(await tokenOf(WORK_MAIL)).toBe(REFRESH);
    const withdrawn = await q('SELECT id FROM mailbox_mapping WHERE grant_withdrawn_at IS NOT NULL ORDER BY id');
    expect(withdrawn.map((r) => r.id)).toEqual([CAL, CONTACTS].sort());
    const audit = await q(`SELECT actor, detail FROM audit_log WHERE action = 'mapping.grant_withdrawn'`);
    expect(audit.map((r) => (r.detail as { mappingId: string }).mappingId).sort()).toEqual([CAL, CONTACTS].sort());
    expect(audit.every((r) => r.actor === 'progress-link')).toBe(true);
    expect(audit.every((r) => (r.detail as { personLinkId?: string }).personLinkId)).toBe(true);

    const after = await request(app).get(`/api/view/${token}`);
    expect(after.body.accounts.map((a: { grant: { state: string } }) => a.grant.state)).toEqual([
      'withdrawn',
      'granted',
    ]);
  });

  it('clears it here when Google does not confirm, and says that too', async () => {
    await grantAs('anna@gmail.com');
    const { token, page } = await progressPage();
    revokeStatus = 503;
    const res = await request(app)
      .post(`/api/view/${token}/withdraw`)
      .send({ account: page.migrations[0]!.account });
    expect(res.status).toBe(200);
    expect(res.body.atGoogle).toBe('not_confirmed');
    expect(await tokenOf(CAL)).toBeNull();
    expect(await tokenOf(CONTACTS)).toBeNull();
  });

  it('takes nothing when the page is stale: a grant given again since is not deleted', async () => {
    await grantAs('anna@gmail.com');
    const { token, page } = await progressPage();
    const fresh = JSON.stringify(SecretStore.encryptCredentials({ refreshToken: '1//given-again' }).encrypted);
    await q('UPDATE mailbox_mapping SET source_secret_ref = $1 WHERE id IN ($2, $3)', [fresh, CAL, CONTACTS]);

    const res = await request(app)
      .post(`/api/view/${token}/withdraw`)
      .send({ account: page.migrations[0]!.account });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('changed');
    expect(res.body.messageNl).toBeTruthy();
    expect(revoked).toEqual([]);
    expect(await tokenOf(CAL)).toBe('1//given-again');
  });

  it('answers nothing_granted for an account that holds no grant, and 400 for a body naming none', async () => {
    const { token, page } = await progressPage();
    const none = await request(app)
      .post(`/api/view/${token}/withdraw`)
      .send({ account: page.migrations[2]!.account });
    expect(none.status).toBe(409);
    expect(none.body.error).toBe('nothing_granted');
    const empty = await request(app).post(`/api/view/${token}/withdraw`).send({});
    expect(empty.status).toBe(400);
    // In the one shape, its Dutch beside it (workplan 0182 T3).
    expect(empty.body).toEqual({
      error: 'invalid_body',
      message: 'Send { account } or { destination } as this page read it.',
      messageNl: 'Stuur { account } of { destination } zoals deze pagina het las.',
    });
    expect(
      (await request(app).post(`/api/view/${token}/withdraw`).send({ account: 'anna@gmail.com' })).status,
    ).toBe(400);
    expect(revoked).toEqual([]);
  });
});
