// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE MICROSOFT 365 TENANT EACH DOOR KEEPS, ON A REAL DATABASE (workplan 0178).
 *
 * A tenant id is one part of the address Microsoft's sign-in is asked at,
 * `https://login.microsoftonline.com/<tenant>/oauth2/v2.0/token`, in a request
 * that carries a client secret. So it is kept in one of Microsoft's three forms
 * only, a GUID, a domain name or one of its words for a kind of account, and
 * without the space a paste brings. Anything else is refused where it is typed.
 *
 * The unit tests hold the shape the doors share, and the rotation up to its
 * probe, on a row they make up. Here every door is asked of the API as
 * `app_user`, and what it left is read back from the rows. All the API asks of
 * Microsoft goes through `fetch` (`tls-floor.ts`, and MSAL's requests too), so
 * this file answers for Microsoft, and sees at which address a token was asked.
 *
 * UUID family: `0178e000-e29b-41d4-a716-4466554400XX`.
 */

import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { Pool } from 'pg';
import supertest from 'supertest';
import { SecretStore } from '@openmig/core/secret-store';
import { MICROSOFT_TENANT_FORMS } from '@openmig/shared';
import { asAppUser } from '../../../../packages/testing/src/managed-job.ts';
import { seedMembership } from '../__tests__/seed-membership.ts';
import { resetProbeTestLimit } from '../probe-limit.ts';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const TENANT = '0178e000-e29b-41d4-a716-446655440001';
const OWNER = 'owner-0178e000';
const JWT_SECRET = 'test-secret-for-integration-tests';

const ANNA = 'anna@office.example.test';
const OFFICE = 'office.example.test';
/** The office's own registration at Microsoft. */
const PAIR = { clientId: 'the-office-app', clientSecret: 'the-secret-of-the-app' };

/** What is typed, and what is kept of it: one of each form, the domain name pasted with a space around it. */
const TAKEN = [
  ['0178E000-e29b-41d4-a716-446655440099', '0178E000-e29b-41d4-a716-446655440099'],
  [` ${OFFICE}\n`, OFFICE],
  ['Organizations', 'Organizations'],
] as const;
const KEPT = TAKEN.map(([, kept]) => kept);

/** In none of the forms: more of the path, one label, an address, a step up. */
const REFUSED = [`${OFFICE}/oauth2/v2.0/token?`, 'office', '192.0.2.10', '..'] as const;

let owner: Pool;
let request: ReturnType<typeof supertest>;

const send = (method: 'post' | 'put', path: string, body: object) =>
  request[method](path)
    .set('Authorization', `Bearer ${jwt.sign({ sub: OWNER, tenantId: TENANT, role: 'owner', email: ANNA }, JWT_SECRET)}`)
    .send(body);

/** Each address a token was asked at, once, in small letters, as MSAL writes a GUID. */
const asked = new Set<string>();
const signInOf = (...tenants: readonly string[]): Set<string> =>
  new Set(tenants.map((t) => `https://login.microsoftonline.com/${t}/oauth2/v2.0/token`.toLowerCase()));

/** Microsoft: a token for whoever asks, Anna's account, and nothing in it. */
const microsoft: typeof fetch = async (input) => {
  const { origin, pathname } = new URL(input instanceof Request ? input.url : input);
  if (origin === 'https://login.microsoftonline.com') {
    asked.add(`${origin}${pathname}`.toLowerCase());
    return Response.json({
      access_token: 'a-token',
      refresh_token: 'a-grant',
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'Mail.Read Calendars.Read',
    });
  }
  if (origin === 'https://graph.microsoft.com') return Response.json({ mail: ANNA, userPrincipalName: ANNA, value: [] });
  throw new Error(`nothing else is asked for: ${origin}${pathname}`);
};

/** What is typed of a Microsoft account, for each of the kinds that reach one. */
const typedOf = (type: string, tenantId: string) => ({
  username: ANNA,
  ...PAIR,
  tenantId,
  ...(type === 'microsoft' ? { refreshToken: 'a-grant' } : {}),
});

/** A new migration from it. */
const migration = (type: string, tenantId: string) =>
  send('post', '/api/migrations', {
    name: 'The office moves',
    sourceType: type,
    targetType: 'jmap',
    sourceConfig: typedOf(type, tenantId),
    targetConfig: { host: 'jmap.example.test', port: 443, username: 'anna@example.test', password: 'a-password' },
    syncConfig: { domains: ['email'] },
  });

/** The same, saved by itself: tested first, so Microsoft is asked. */
const account = (type: string, tenantId: string) =>
  send('post', '/api/connections', { role: 'source', type, displayName: 'The office', values: typedOf(type, tenantId) });

/** A new sign-in for a saved account, through the same registration; with a tenant, or as the page sends it, with none. */
const reconnect = (id: string, tenantId?: string) =>
  send('put', `/api/connections/${id}/credentials`, {
    values: { username: ANNA, ...PAIR, refreshToken: 'a-newer-grant', ...(tenantId === undefined ? {} : { tenantId }) },
  });

const consent = (tenantId: string) =>
  send('post', '/api/migrations/microsoft/authorize', { ...PAIR, tenantId, domains: ['email'], account: ANNA });

const testOfOneSide = (tenantId: string) =>
  send('post', '/api/migrations/test-connection', { side: 'source', sourceType: 'graph', sourceConfig: typedOf('graph', tenantId) });

/** The id a door gave what it saved. */
const saved = async (made: ReturnType<typeof send>): Promise<string> => {
  const { status, body } = await made;
  expect(status, JSON.stringify(body)).toBe(201);
  return (body as { id: string }).id;
};

/** The tenant in each saved account, in the order saved: in its settings, and in the login only a pass can read. */
const tenants = async (): Promise<Array<[settings: unknown, login: unknown]>> => {
  const { rows } = await owner.query<{ config: { tenantId?: unknown }; secret_ref: string }>(
    `SELECT config, secret_ref FROM connection WHERE tenant_id = $1 AND role = 'source' ORDER BY created_at`,
    [TENANT],
  );
  return rows.map((r) => [r.config.tenantId, SecretStore.decryptCredentials(r.secret_ref).tenantId]);
};

/** Mail over Graph has its tenant in both; every other kind in the login alone. */
const keptBy = (type: string) => KEPT.map((tenant) => [type === 'graph' ? tenant : undefined, tenant]);

/** Everything the organisation has, to see that a refusal changed none of it. */
const everything = async (): Promise<unknown> => {
  const { rows } = await owner.query(
    `SELECT (SELECT json_agg(c ORDER BY c.id) FROM connection c WHERE c.tenant_id = $1) AS accounts,
            (SELECT json_agg(b ORDER BY b.id) FROM mailbox b WHERE b.tenant_id = $1) AS mailboxes,
            (SELECT json_agg(m ORDER BY m.id) FROM mailbox_mapping m WHERE m.tenant_id = $1) AS migrations`,
    [TENANT],
  );
  return rows[0];
};

/** A saved account as it can stand from before 2026-12-01, when no door asked for a form. */
async function savedBefore(id: string, tenantId: string): Promise<void> {
  const { rows } = await owner.query<{ secret_ref: string }>('SELECT secret_ref FROM connection WHERE id = $1', [id]);
  const login = { ...SecretStore.decryptCredentials(rows[0]!.secret_ref), tenantId };
  await owner.query(
    `UPDATE connection
        SET secret_ref = $2, config = CASE WHEN config ? 'tenantId' THEN config || jsonb_build_object('tenantId', $3::text) ELSE config END
      WHERE id = $1`,
    [id, JSON.stringify(SecretStore.encryptCredentials(login).encrypted), tenantId],
  );
}

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', JWT_SECRET);
  vi.stubEnv('SECRET_ENCRYPTION_KEY', randomBytes(32).toString('hex'));
  vi.stubEnv('APP_DATABASE_URL', asAppUser(PG));
  owner = new Pool({ connectionString: PG });
  request = supertest((await import('../index.ts')).default);
});

beforeEach(async () => {
  asked.clear();
  vi.stubGlobal('fetch', microsoft);
  resetProbeTestLimit();
  await owner.query(`DELETE FROM tenant WHERE id = $1`, [TENANT]);
  await owner.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'The office', 'active')`, [TENANT]);
  await seedMembership(owner, TENANT, OWNER);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await owner.query(`DELETE FROM tenant WHERE id = $1`, [TENANT]);
  await owner.end();
});

describe('a tenant in one of the three forms', () => {
  it.each(['graph', 'oauth2', 'microsoft'])('is kept of a new migration from %s, without the space around it', async (type) => {
    for (const [typed] of TAKEN) await saved(migration(type, typed));
    expect(await tenants()).toEqual(keptBy(type));
  });

  it.each(['graph', 'microsoft'])('is kept of a new %s account, and is where its token is asked', async (type) => {
    for (const [typed] of TAKEN) await saved(account(type, typed));
    expect(await tenants()).toEqual(keptBy(type));
    // An app signs in at one directory: for one of the words MSAL asks nothing.
    expect(asked).toEqual(signInOf(...(type === 'graph' ? KEPT.slice(0, 2) : KEPT)));
  });

  it('is where a consent sends the person, and where its code is exchanged', async () => {
    for (const [typed, kept] of TAKEN) {
      const started = await consent(typed);
      expect(started.status, JSON.stringify(started.body)).toBe(200);
      const at = new URL((started.body as { url: string }).url);
      expect(`${at.origin}${at.pathname}`).toBe(`https://login.microsoftonline.com/${kept}/oauth2/v2.0/authorize`);

      asked.clear();
      const ended = await request
        .get('/api/migrations/microsoft/callback')
        .query({ state: at.searchParams.get('state'), code: 'a-code' });
      expect(ended.status, ended.text).toBe(200);
      expect(asked).toEqual(signInOf(kept));
    }
  });

  it('is where the test of one side asks', async () => {
    expect((await testOfOneSide(` ${OFFICE} `)).body).toMatchObject({ ok: true });
    expect(asked).toEqual(signInOf(OFFICE));
  });

  it('stays with the registration it was saved with at a new sign-in, or is the one typed then', async () => {
    const id = await saved(account('microsoft', OFFICE));
    asked.clear();
    expect((await reconnect(id)).body).toMatchObject({ rotated: true });
    expect(await tenants()).toEqual([[undefined, OFFICE]]);
    expect(asked).toEqual(signInOf(OFFICE));

    expect((await reconnect(id, ' group.example.test ')).body).toMatchObject({ rotated: true });
    expect(await tenants()).toEqual([[undefined, 'group.example.test']]);
  });
});

describe('a tenant in any other form', () => {
  it.each([
    ['a new migration from graph', 'invalid_body', ({ typed }) => migration('graph', typed)],
    ['a new migration from oauth2', 'invalid_body', ({ typed }) => migration('oauth2', typed)],
    ['a new migration from microsoft', 'invalid_body', ({ typed }) => migration('microsoft', typed)],
    ['a change of a migration', 'invalid_body', ({ typed, moving }) => send('put', `/api/migrations/${moving}`, { sourceConfig: { tenantId: typed } })],
    ['the test of one side', 'invalid_body', ({ typed }) => testOfOneSide(typed)],
    ['a new graph account', 'invalid_values', ({ typed }) => account('graph', typed)],
    ['a new microsoft account', 'invalid_values', ({ typed }) => account('microsoft', typed)],
    ['a new sign-in for an account', 'invalid_values', ({ typed, kept }) => reconnect(kept, typed)],
    ['a consent', 'invalid_microsoft_tenant', ({ typed }) => consent(typed)],
  ] satisfies ReadonlyArray<
    readonly [door: string, error: string, ask: (at: { typed: string; kept: string; moving: string }) => ReturnType<typeof send>]
  >)('is refused by %s, which changes nothing and asks Microsoft nothing', async (_door, error, ask) => {
    const kept = await saved(account('microsoft', OFFICE));
    const moving = await saved(migration('graph', OFFICE));
    const before = await everything();
    asked.clear();

    const said = error === 'invalid_values' ? `tenantId: ${MICROSOFT_TENANT_FORMS}` : MICROSOFT_TENANT_FORMS;
    for (const typed of REFUSED) {
      const { status, body } = await ask({ typed, kept, moving });
      expect([status, body.error, body.message], typed).toEqual([400, error, said]);
    }
    expect(await everything()).toEqual(before);
    expect(asked).toEqual(new Set());
  });

  it.each(['graph', 'microsoft'])('saved with a %s account before any door asked, is refused at its next use, and no address is asked', async (type) => {
    const id = await saved(account(type, OFFICE));
    for (const tenant of REFUSED) {
      await savedBefore(id, tenant);
      asked.clear();
      const used = await send('post', `/api/connections/${id}/test`, {});
      expect(used.body, tenant).toMatchObject({ ok: false, reason: MICROSOFT_TENANT_FORMS });
      expect(asked, tenant).toEqual(new Set());
    }
  });

  it('saved with an account before any door asked, is not carried into a new sign-in: the right one is asked for, and taken', async () => {
    const id = await saved(account('microsoft', OFFICE));
    for (const tenant of REFUSED) {
      await savedBefore(id, tenant);
      const before = await everything();
      asked.clear();
      const refused = await reconnect(id);
      expect([refused.status, refused.body], tenant).toEqual([
        400,
        { error: 'invalid_values', message: `tenantId: ${MICROSOFT_TENANT_FORMS}`, fields: ['tenantId'] },
      ]);
      expect(await everything()).toEqual(before);
      expect(asked).toEqual(new Set());
    }
    expect((await reconnect(id, OFFICE)).body).toMatchObject({ rotated: true });
    expect(await tenants()).toEqual([[undefined, OFFICE]]);
  });
});
