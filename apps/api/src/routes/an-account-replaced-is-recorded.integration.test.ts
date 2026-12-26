// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ACCOUNT REPLACED IS RECORDED (workplan 0137 T4).
 *
 * `PUT /api/connections/:id/credentials` keeps the connection's server and
 * replaces the account on it. For a target that is the user name and password
 * every migration on the connection writes into, so a second person with an
 * account on the same server can repoint the migration at their own account,
 * and the probe passes, because the account is real (0137 §4). Until T4 the
 * only record was `connection.qualified`, which a plain Test press writes too,
 * and nothing in it said the account had changed.
 *
 * What this holds, against a real Postgres as `app_user` under row security,
 * through the real route, with the probe and the account qualifier stubbed
 * (nothing here reaches a network):
 *
 * - a replacement that is stored writes one `connection.credentials_replaced`
 *   row with the caller as actor, in the update's own transaction, naming the
 *   connection by id, side and kind, with `accountStored: true`, and, where
 *   another address was typed than the one it is saved under, that it changed
 *   (`addressChanged`, 2026-12-24; `an-address-put-right.integration.test.ts`);
 * - one the probe refuses stores nothing and still writes one row, with
 *   `accountStored: false`: somebody tried;
 * - a request refused before any probe, or for another organisation's
 *   connection, writes none;
 * - nor does one whose connection was deleted while the new account was
 *   probed: the update changed nothing, so the answer is 404, not `rotated`;
 * - no address, user name or password goes in the record;
 * - the update and its record are one transaction: a record that cannot be
 *   written leaves the old account in place;
 * - the account that is stored is the one that reads there, added or replaced:
 *   characters nobody can see go from its name, and its password is kept as it
 *   came (workplan 0108 T8 (e), 2026-12-24).
 */

process.env.JWT_SECRET = 'test-secret-for-account-replaced-tests';
// 32-byte key (64 hex chars) so SecretStore can encrypt/decrypt.
process.env.SECRET_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { SecretStore } from '@openmig/core/secret-store';

/** The stubbed probe's answer, and what happens while it is being asked (a delete, say). */
const probe = vi.hoisted(() => ({ ok: true, meanwhile: undefined as undefined | (() => Promise<unknown>) }));

vi.mock('@openmig/orchestration/probe-connection', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/orchestration/probe-connection')>();
  const answer = async () => {
    await probe.meanwhile?.();
    return probe.ok
      ? { ok: true, detail: 'stubbed', outcome: { code: 'connectedSession' } }
      : { ok: false, reason: 'stubbed', outcome: { code: 'providerRefused' } };
  };
  return { ...actual, probeTargetConnection: vi.fn(answer), probeSourceConnection: vi.fn(answer) };
});

// The re-qualification after a stored rotation would ask the server what the
// account carries; this file is about the record, not the measurement.
vi.mock('@openmig/orchestration/account-qualification', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/orchestration/account-qualification')>();
  return { ...actual, qualifyAccount: vi.fn(async () => undefined) };
});

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

const appUserUrl = (u: string): string => {
  const url = new URL(u);
  url.username = 'app_user';
  url.password = 'app_password';
  return url.toString();
};
process.env.APP_DATABASE_URL = appUserUrl(PG_CONNECTION_STRING);

const app = (await import('../index.ts')).default;
const { seedMembership } = await import('../__tests__/seed-membership.ts');
const { resetProbeTestLimit } = await import('../probe-limit.ts');

// UUID family 7c4a0000-…, unused elsewhere in the repo.
const TENANT = '7c4a0000-e29b-41d4-a716-446655440001';
const OTHER = '7c4a0000-e29b-41d4-a716-446655440002';
const TARGET = '7c4a0000-e29b-41d4-a716-446655440011';
const SOURCE = '7c4a0000-e29b-41d4-a716-446655440012';

const OLD = { username: 'anna@example.invalid', password: 'the-old-password' };
const NEW = { url: 'https://cloud.example.invalid/remote.php/dav', username: 'someone-else@example.invalid', password: 'a-new-password' };

function token(tenantId: string): string {
  return jwt.sign(
    { sub: `user-${tenantId}`, tenantId, role: 'owner', email: `user@${tenantId}.test` },
    process.env.JWT_SECRET!,
  );
}

/** Stored the way the create route stores it: the encrypted object, JSON-encoded, in `secret_ref`. */
const stored = (credentials: Record<string, string>): string =>
  JSON.stringify(SecretStore.encryptCredentials(credentials).encrypted);

describe('PUT /api/connections/:id/credentials records who replaced the account', () => {
  let pool: Pool;
  let request: ReturnType<typeof supertest>;

  const replacementsOf = (id: string) =>
    pool.query<{ tenant_id: string; actor: string; entity: string; detail: Record<string, unknown> }>(
      `SELECT tenant_id, actor, entity, detail FROM audit_log
        WHERE action = 'connection.credentials_replaced' AND detail ->> 'connectionId' = $1
        ORDER BY at`,
      [id],
    );

  const storedAccount = async (id = TARGET): Promise<Record<string, string>> => {
    const row = await pool.query<{ secret_ref: string }>(`SELECT secret_ref FROM connection WHERE id = $1`, [id]);
    return SecretStore.decryptCredentials(row.rows[0]!.secret_ref);
  };

  const replace = (values: Record<string, string>, tenantId = TENANT) =>
    request
      .put(`/api/connections/${TARGET}/credentials`)
      .set('Authorization', `Bearer ${token(tenantId)}`)
      .send({ values });

  beforeAll(async () => {
    pool = new Pool({ connectionString: PG_CONNECTION_STRING });
    await pool.query(
      `INSERT INTO tenant (id, name, status, settings)
       VALUES ($1, 'Replaced A', 'active', '{}'), ($2, 'Replaced B', 'active', '{}')
       ON CONFLICT (id) DO NOTHING`,
      [TENANT, OTHER],
    );
    await seedMembership(pool, TENANT, `user-${TENANT}`);
    await seedMembership(pool, OTHER, `user-${OTHER}`);
    request = supertest(app);
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM tenant WHERE id IN ($1, $2)`, [TENANT, OTHER]);
    await pool.end();
  });

  beforeEach(async () => {
    probe.ok = true;
    probe.meanwhile = undefined;
    resetProbeTestLimit();
    await pool.query(`DELETE FROM audit_log WHERE tenant_id IN ($1, $2)`, [TENANT, OTHER]);
    await pool.query(`DELETE FROM connection WHERE id IN ($1, $2)`, [TARGET, SOURCE]);
    await pool.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, secret_ref, status)
       VALUES ($1, $2, 'target', 'nextcloud', 'Anna at the family cloud', $3, $4, 'connected')`,
      [TARGET, TENANT, JSON.stringify({ url: NEW.url, username: OLD.username }), stored(OLD)],
    );
  });

  it('a replacement that is stored writes one row: the caller, the id, side and kind, accountStored true', async () => {
    const res = await replace(NEW);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.rotated).toBe(true);
    expect(await storedAccount()).toMatchObject({ username: NEW.username, password: NEW.password });

    const recorded = (await replacementsOf(TARGET)).rows;
    expect(recorded, 'the replacement left no record of who made it').toHaveLength(1);
    expect(recorded[0]).toEqual({
      tenant_id: TENANT,
      actor: `user-${TENANT}`,
      entity: 'connection',
      detail: { connectionId: TARGET, side: 'target', kind: 'nextcloud', accountStored: true, addressChanged: true },
    });
    // Not the old account, not the new one, not the password, not the server.
    expect(JSON.stringify(recorded[0]!.detail)).not.toMatch(/@|password|example|Anna/);
  });

  it('takes what the account list says of a Nextcloud destination, sent back with a new password', async () => {
    // What the panel does when it opens (`Connections.tsx`): it starts from
    // what the row knows and what it is saved as, and somebody types the one
    // thing that changed. Until 2026-12-26 the list left the address out, the
    // one box this kind requires, and the answer was "To continue, fill in:
    // DAV base URL": for an address the account has, to a door that does not
    // store it.
    const page = await request.get('/api/connections').set('Authorization', `Bearer ${token(TENANT)}`);
    const shown = (
      page.body.connections as Array<{
        id: string;
        knownValues?: Record<string, string>;
        savedAs?: Record<string, string>;
      }>
    ).find((c) => c.id === TARGET);
    expect(shown?.knownValues, JSON.stringify(shown)).toMatchObject({ url: NEW.url });

    const res = await replace({ ...shown!.knownValues, ...shown!.savedAs, password: NEW.password });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.rotated).toBe(true);
    // The new password, under the account it had.
    expect(await storedAccount()).toMatchObject({ username: OLD.username, password: NEW.password });
  });

  it('asks for no server address, and checks the new sign-in against the server the account has', async () => {
    // A rotation replaces a sign-in, not where the migrations on the account
    // are rooted. Until 2026-12-26 this door demanded the server's address all
    // the same ("Still needed: url") and stored none of it, so another address
    // typed there was checked against the old server and called replaced.
    const { probeTargetConnection } = await import('@openmig/orchestration/probe-connection');
    const asked = vi.mocked(probeTargetConnection);
    asked.mockClear();

    const enough = await replace({ username: OLD.username, password: NEW.password });
    expect(enough.status, JSON.stringify(enough.body)).toBe(200);
    expect(enough.body.rotated).toBe(true);

    // What an older page still sends is dropped before anything is shaped: a
    // port nobody uses is not refused for not being a number.
    const elsewhere = await replace({
      url: 'https://elsewhere.example.invalid/remote.php/dav',
      host: 'elsewhere.example.invalid',
      port: 'not a number',
      username: OLD.username,
      password: 'another-new-password',
    });
    expect(elsewhere.status, JSON.stringify(elsewhere.body)).toBe(200);
    expect(elsewhere.body.rotated).toBe(true);

    expect(asked).toHaveBeenCalledTimes(2);
    for (const [, checkedAt] of asked.mock.calls) {
      expect(checkedAt).toMatchObject({ url: NEW.url });
      expect(JSON.stringify(checkedAt)).not.toContain('elsewhere');
    }
    const row = await pool.query(`SELECT config FROM connection WHERE id = $1`, [TARGET]);
    expect(row.rows[0].config).toMatchObject({ url: NEW.url });
    expect(JSON.stringify(row.rows[0].config)).not.toContain('elsewhere');
    expect(await storedAccount()).toMatchObject({ username: OLD.username, password: 'another-new-password' });
  });

  it('still asks for what it stores: a password, and whose account it is', async () => {
    const noPassword = await replace({ username: OLD.username });
    expect(noPassword.status, JSON.stringify(noPassword.body)).toBe(400);
    expect(noPassword.body).toMatchObject({ error: 'missing_fields', fields: ['password'] });

    const nobody = await replace({ password: NEW.password });
    expect(nobody.status, JSON.stringify(nobody.body)).toBe(400);
    expect(nobody.body).toMatchObject({ error: 'missing_fields', fields: ['username'] });
    expect(await storedAccount()).toMatchObject(OLD);
  });

  it("a source's replacement is recorded as a source: the side is the connection's own", async () => {
    await pool.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, secret_ref, status)
       VALUES ($1, $2, 'source', 'imap', 'Anna at the old provider', $3, $4, 'connected')`,
      [
        SOURCE,
        TENANT,
        JSON.stringify({ host: 'imap.example.invalid', port: 993, username: OLD.username }),
        stored({ host: 'imap.example.invalid', port: '993', ...OLD }),
      ],
    );
    const res = await request
      .put(`/api/connections/${SOURCE}/credentials`)
      .set('Authorization', `Bearer ${token(TENANT)}`)
      .send({ values: { host: 'imap.example.invalid', port: '993', username: NEW.username, password: NEW.password } });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.rotated).toBe(true);

    expect((await replacementsOf(SOURCE)).rows.map((r) => r.detail)).toEqual([
      { connectionId: SOURCE, side: 'source', kind: 'imap', accountStored: true, addressChanged: true },
    ]);
  });

  it('records nothing, and stores nothing, when the connection was deleted while the new account was probed', async () => {
    // The route reads the connection, probes the new account (seconds, over
    // the network), and only then stores it. A delete in between leaves the
    // update nothing to change: answering `rotated: true` and recording
    // `accountStored: true` would say an account was stored that was not.
    probe.meanwhile = () => pool.query(`DELETE FROM connection WHERE id = $1`, [TARGET]);
    const res = await replace(NEW);
    expect(res.status, JSON.stringify(res.body)).toBe(404);
    // In the one shape (0182 T3), under the code an unknown connection is refused with.
    expect(res.body).toEqual({ error: 'connection_not_found', message: 'No such connection.' });
    expect((await replacementsOf(TARGET)).rows, 'a stored account was recorded that was never stored').toEqual([]);
  });

  it('one the probe refuses stores nothing, and still writes one row with accountStored false', async () => {
    probe.ok = false;
    const res = await replace(NEW);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.rotated).toBe(false);
    expect(await storedAccount()).toEqual(OLD);

    expect((await replacementsOf(TARGET)).rows.map((r) => [r.actor, r.detail])).toEqual([
      [`user-${TENANT}`, { connectionId: TARGET, side: 'target', kind: 'nextcloud', accountStored: false, addressChanged: false }],
    ]);
  });

  it('records nothing for a request refused before the probe, or for another organisation', async () => {
    // A required field missing: refused with 400 before anything is probed.
    const missing = await replace({ url: NEW.url, username: NEW.username });
    expect(missing.status, JSON.stringify(missing.body)).toBe(400);
    // Another organisation's connection is not found.
    const elsewhere = await replace(NEW, OTHER);
    expect(elsewhere.status, JSON.stringify(elsewhere.body)).toBe(404);

    expect((await replacementsOf(TARGET)).rows).toEqual([]);
    expect(await storedAccount()).toEqual(OLD);
  });

  it('keeps a name as it reads and a password as it came, for an account added and for one replaced', async () => {
    // An address copied from a page can carry a character no screen shows. The
    // server refuses such a name as a wrong password, with nothing to correct.
    const typed = { username: '\u202asomeone-else@exam\u200bple.invalid\u2060 ', password: ' as typed\u200b' };
    const kept = { username: NEW.username, password: typed.password };

    const added = await request
      .post('/api/connections')
      .set('Authorization', `Bearer ${token(TENANT)}`)
      .send({ role: 'target', type: 'imap', displayName: 'A mailbox', values: { host: 'imap.example.invalid', port: '993', ...typed } });
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    const id = added.body.id as string;
    expect(await storedAccount(id)).toMatchObject(kept);
    // The name stands beside the login too: a pass reads it there, and the page shows it.
    const row = await pool.query(`SELECT config FROM connection WHERE id = $1`, [id]);
    expect(row.rows[0].config).toMatchObject({ user: NEW.username });
    const page = await request.get('/api/connections').set('Authorization', `Bearer ${token(TENANT)}`);
    const shown = (page.body.connections as Array<{ id: string; knownValues: unknown }>).find((c) => c.id === id);
    expect(shown?.knownValues).toMatchObject({ username: NEW.username });

    const replaced = await replace({ url: NEW.url, ...typed });
    expect(replaced.body, JSON.stringify(replaced.body)).toMatchObject({ rotated: true });
    expect(await storedAccount()).toMatchObject(kept);
  });

  it('keeps the old account when the record cannot be written: the update and its record are one transaction', async () => {
    await pool.query(`CREATE OR REPLACE FUNCTION refuse_t4_credentials_replaced() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'the record is refused'; END $$`);
    await pool.query(`CREATE TRIGGER refuse_t4_credentials_replaced BEFORE INSERT ON audit_log
      FOR EACH ROW WHEN (NEW.action = 'connection.credentials_replaced' AND NEW.detail ->> 'connectionId' = '${TARGET}')
      EXECUTE FUNCTION refuse_t4_credentials_replaced()`);
    try {
      const res = await replace(NEW);
      expect(res.status, JSON.stringify(res.body)).toBe(500);
      expect(await storedAccount(), 'the account was replaced with no record of who did it').toEqual(OLD);
    } finally {
      await pool.query('DROP TRIGGER IF EXISTS refuse_t4_credentials_replaced ON audit_log');
      await pool.query('DROP FUNCTION IF EXISTS refuse_t4_credentials_replaced()');
    }
  });
});
