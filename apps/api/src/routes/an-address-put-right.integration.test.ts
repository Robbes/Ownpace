// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SAVED ACCOUNT'S ADDRESS, PUT RIGHT, BESIDE A PASS OF IT (2026-12-24;
 * workplan 0108 T8 (e)).
 *
 * What each kind may change is `an-address-put-right.unit.test.ts`'s, over a
 * ledger with one connection. This is what only a real PostgreSQL shows: the
 * same door as `app_user` under row security, and two connections at once.
 *
 * - The address of an account nothing was copied through changes in every
 *   place that keeps it, and nowhere in another organisation that has an
 *   account under the same one; a record that cannot be written leaves all of
 *   them as they were.
 * - A pass that begins while the change is being written waits for it, and
 *   then reads the new address. Its run row is what waits: the change holds
 *   the migration's row, which that row refers to.
 * - A pass that began first is what the change waits for, whether it wrote its
 *   run row or its first item: the change is then refused, and nothing of the
 *   account is different.
 * - An edit of the migration's own settings waits as well. It lays them over
 *   what it read, so read beside the change it would bring the old address back.
 * - So does a person who signs in through a link, or types a password there:
 *   whose account it is, is read once the change is stored, and nothing for the
 *   old address is kept. What they stored first, the change finds. Both hold
 *   the same rows in the same order, so the two never wait for each other in
 *   turn, whichever side's address it is.
 * - Once something was copied into a destination, another login of it is
 *   refused, and its own login with a new password is not.
 */

process.env.JWT_SECRET = 'test-secret-for-an-address-put-right';
// 32-byte key (64 hex chars) so SecretStore can encrypt/decrypt.
process.env.SECRET_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { Pool, type PoolClient } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { SecretStore } from '@openmig/core/secret-store';
import { RunStore, withTenant } from '@openmig/ledger';
import { asMappingId, asTenantId } from '@openmig/shared';

vi.mock('@openmig/orchestration/probe-connection', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/orchestration/probe-connection')>();
  const answer = async () => ({ ok: true, detail: 'stubbed', outcome: { code: 'connectedSession' } });
  return { ...actual, probeTargetConnection: vi.fn(answer), probeSourceConnection: vi.fn(answer) };
});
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
const { storeGrantedToken } = await import('./migrations/grant-ending.ts');
const { storePersonGrant, storePersonPassword } = await import('./migrations/person-grant-ending.ts');
const { accountRef } = await import('./migrations/person-grant-subject.ts');

// UUID family c0441ec7-…, unused elsewhere in the repo.
const TENANT = 'c0441ec7-e29b-41d4-a716-446655440001';
const OTHER = 'c0441ec7-e29b-41d4-a716-446655440002';
const SOURCE = 'c0441ec7-e29b-41d4-a716-446655440011';
const TARGET = 'c0441ec7-e29b-41d4-a716-446655440012';
const THEIRS = 'c0441ec7-e29b-41d4-a716-446655440013';
const SOURCE_BOX = 'c0441ec7-e29b-41d4-a716-446655440021';
const TARGET_BOX = 'c0441ec7-e29b-41d4-a716-446655440022';
const MAPPING = 'c0441ec7-e29b-41d4-a716-446655440031';
const SECOND = 'c0441ec7-e29b-41d4-a716-446655440032';
const PERSON = 'c0441ec7-e29b-41d4-a716-446655440041';
const LINK = 'c0441ec7-e29b-41d4-a716-446655440051';

const SAVED = 'ana@example.org';
const TYPED = 'anna@example.org';
const SERVER = { host: 'server.example.org', port: '993' };

const sealed = (creds: Record<string, string>) => JSON.stringify(SecretStore.encryptCredentials(creds).encrypted);

describe('a saved account’s address, put right beside a pass of it', () => {
  let pool: Pool;
  let request: ReturnType<typeof supertest>;

  const put = (path: string, body: object) =>
    request
      .put(path)
      .set(
        'Authorization',
        `Bearer ${jwt.sign({ sub: `user-${TENANT}`, tenantId: TENANT, role: 'owner', email: 'owner@example.org' }, process.env.JWT_SECRET!)}`,
      )
      .send(body);
  const replace = (id: string, username: string) =>
    put(`/api/connections/${id}/credentials`, { values: { ...SERVER, username, password: 'the-new-password' } });

  /** Every place that keeps the address, as it stands. */
  const everywhere = async () => {
    const { rows } = await pool.query(
      `SELECT c.display_name, c.config ->> 'user' AS in_the_settings, c.secret_ref, b.primary_address,
              m.source_config_override ->> 'user' AS on_the_migration
         FROM connection c JOIN mailbox b ON b.connection_id = c.id JOIN mailbox_mapping m ON m.source_mailbox_id = b.id
        WHERE c.id = $1`,
      [SOURCE],
    );
    const { secret_ref, ...row } = rows[0] as { secret_ref: string } & Record<string, string>;
    return { ...row, in_the_credentials: SecretStore.decryptCredentials(secret_ref).username };
  };
  const all = (address: string) => ({
    display_name: address,
    in_the_settings: address,
    primary_address: address,
    on_the_migration: address,
    in_the_credentials: address,
  });
  const recorded = async () =>
    (await pool.query(`SELECT detail FROM audit_log WHERE tenant_id = $1 AND action = 'connection.credentials_replaced'`, [TENANT])).rows.map(
      (r) => r.detail as Record<string, unknown>,
    );
  const copied = (client: Pool | PoolClient) =>
    client.query(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
       VALUES ($1, $2, 'email', 'INBOX', 'the-first', 'the-first', 'copied')`,
      [TENANT, MAPPING],
    );

  /** Until some other session waits for a lock, or two do, so nothing here is timed. */
  const somebodyWaits = async (forWhat: string, howMany = 1) => {
    for (let i = 0; i < 200; i++) {
      const { rows } = await pool.query(
        `SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database() AND query ILIKE $1`,
        [`%${forWhat}%`],
      );
      if (rows.length >= howMany) return;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error(`nobody came to wait for: ${forWhat}`);
  };

  beforeAll(async () => {
    pool = new Pool({ connectionString: PG_CONNECTION_STRING });
    await pool.query(
      `INSERT INTO tenant (id, name, status, settings) VALUES ($1, 'Put right A', 'active', '{}'), ($2, 'Put right B', 'active', '{}')
       ON CONFLICT (id) DO NOTHING`,
      [TENANT, OTHER],
    );
    await seedMembership(pool, TENANT, `user-${TENANT}`);
    request = supertest(app);
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM tenant WHERE id IN ($1, $2)`, [TENANT, OTHER]);
    await pool.end();
  });

  beforeEach(async () => {
    resetProbeTestLimit();
    await pool.query(`DELETE FROM audit_log WHERE tenant_id = $1`, [TENANT]);
    await pool.query(`DELETE FROM run WHERE tenant_id = $1`, [TENANT]);
    await pool.query(`DELETE FROM connection WHERE tenant_id IN ($1, $2)`, [TENANT, OTHER]);
    await pool.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, secret_ref, status) VALUES
         ($1, $3, 'source', 'imap', $5, $6, $7, 'connected'),
         ($2, $3, 'target', 'webdav', 'The destination', $8, $7, 'connected'),
         ($9, $4, 'source', 'imap', $5, $6, $7, 'connected')`,
      [
        SOURCE,
        TARGET,
        TENANT,
        OTHER,
        SAVED,
        JSON.stringify({ type: 'imap', host: SERVER.host, port: 993, user: SAVED }),
        sealed({ username: SAVED, password: 'the-old-password' }),
        JSON.stringify({ host: SERVER.host, port: 443, useSsl: true }),
        THEIRS,
      ],
    );
    await pool.query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, external_id, primary_address)
       VALUES ($1, $3, $4, 'user', 'primary', $6), ($2, $3, $5, 'user', 'primary', $6)`,
      [SOURCE_BOX, TARGET_BOX, TENANT, SOURCE, TARGET, SAVED],
    );
    await pool.query(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, name, source_config_override)
       VALUES ($1, $2, $3, $4, 'active', 'The migration', $5)`,
      [MAPPING, TENANT, SOURCE_BOX, TARGET_BOX, JSON.stringify({ user: SAVED })],
    );
  });

  it('changes in every place at once, and in no other organisation', async () => {
    expect(await everywhere()).toEqual(all(SAVED));
    const res = await replace(SOURCE, TYPED);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.rotated).toBe(true);
    expect(await everywhere()).toEqual(all(TYPED));
    expect(await recorded()).toEqual([
      { connectionId: SOURCE, side: 'source', kind: 'imap', accountStored: true, addressChanged: true },
    ]);
    const theirs = (await pool.query('SELECT display_name, config FROM connection WHERE id = $1', [THEIRS])).rows[0];
    expect(theirs).toMatchObject({ display_name: SAVED, config: { user: SAVED } });
  });

  it('and in none where the record of it cannot be written', async () => {
    await pool.query(`CREATE OR REPLACE FUNCTION refuse_an_address_put_right() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'the record is refused'; END $$`);
    await pool.query(`CREATE TRIGGER refuse_an_address_put_right BEFORE INSERT ON audit_log
      FOR EACH ROW WHEN (NEW.detail ->> 'connectionId' = '${SOURCE}') EXECUTE FUNCTION refuse_an_address_put_right()`);
    try {
      const res = await replace(SOURCE, TYPED);
      expect(res.status, JSON.stringify(res.body)).toBe(500);
      expect(await everywhere()).toEqual(all(SAVED));
    } finally {
      await pool.query('DROP TRIGGER IF EXISTS refuse_an_address_put_right ON audit_log');
      await pool.query('DROP FUNCTION IF EXISTS refuse_an_address_put_right()');
    }
  });

  it('a pass that begins while it is written waits, and then reads the new address', async () => {
    // Hold the change at its last write, its audit row, with every lock taken.
    const gate = await pool.connect();
    const asThePass = new Pool({ connectionString: process.env.APP_DATABASE_URL });
    try {
      await gate.query('BEGIN');
      await gate.query('LOCK TABLE audit_log IN SHARE MODE');
      const changing = replace(SOURCE, TYPED).then((r) => r);
      await somebodyWaits('insert into "audit_log"');

      // As a pass does it (`run-delta-sync.ts`): its run row first, then the account.
      let began = false;
      const pass = (async () => {
        await withTenant(asThePass, asTenantId(TENANT), (db) =>
          new RunStore(db).startRun({ tenantId: asTenantId(TENANT), mappingId: asMappingId(MAPPING), kind: 'incremental' }),
        );
        began = true;
        return everywhere();
      })();
      await somebodyWaits('insert into "run"');
      expect(began, 'the pass began beside a change that was not written yet').toBe(false);

      await gate.query('COMMIT');
      expect((await changing).body).toMatchObject({ rotated: true });
      expect(await pass).toEqual(all(TYPED));
    } finally {
      await gate.query('ROLLBACK').catch(() => {});
      gate.release();
      await asThePass.end();
    }
  });

  it.each([
    // Each lays the migration's own settings over themselves, but for what it is about.
    ['copy everything', 'imap', { type: 'imap', host: SERVER.host, port: 993 }, { recentOnly: { days: 90, anchor: '2026-12-01T00:00:00.000Z' } }, { recentOnly: false }, {}],
    [
      'another file format',
      'google',
      { type: 'google' },
      {},
      { sourceConfig: { nativeFilePolicy: 'export-pdf' } },
      { nativeFilePolicy: 'export-pdf', nativeFilePolicies: {} },
    ],
    [
      'which shared calendars',
      'google',
      { type: 'google' },
      { calendars: { copyNotOwned: [] } },
      { calendars: { copyNotOwned: ['/calendars/the-club/'] } },
      { calendars: { copyNotOwned: ['/calendars/the-club/'] } },
    ],
  ] as const)('an edit of the migration beside it (%s) waits too, and does not bring the old address back', async (_what, kind, config, itsOwn, edit, then) => {
    const key = { subject: SAVED, serviceAccountKey: '{"client_email":"robot@example.org"}' };
    await pool.query('UPDATE connection SET kind = $2, config = $3, secret_ref = $4 WHERE id = $1', [
      SOURCE,
      kind,
      JSON.stringify({ ...config, user: SAVED }),
      sealed(kind === 'google' ? key : { username: SAVED, password: 'the-old-password' }),
    ]);
    await pool.query('UPDATE mailbox_mapping SET source_config_override = $2 WHERE id = $1', [MAPPING, JSON.stringify({ user: SAVED, ...itsOwn })]);
    const gate = await pool.connect();
    try {
      await gate.query('BEGIN');
      await gate.query('LOCK TABLE audit_log IN SHARE MODE');
      const changing = (
        kind === 'google'
          ? put(`/api/connections/${SOURCE}/credentials`, { values: { username: TYPED, serviceAccountKey: key.serviceAccountKey } })
          : replace(SOURCE, TYPED)
      ).then((r) => r);
      await somebodyWaits('insert into "audit_log"');
      const editing = put(`/api/migrations/${MAPPING}`, edit).then((r) => r);
      await somebodyWaits('"mailbox_mapping"');
      await gate.query('COMMIT');
      const changed = await changing;
      expect(changed.body, JSON.stringify(changed.body)).toMatchObject({ rotated: true });
      const edited = await editing;
      expect(edited.status, JSON.stringify(edited.body)).toBe(200);
      const { rows } = await pool.query('SELECT source_config_override FROM mailbox_mapping WHERE id = $1', [MAPPING]);
      expect(rows[0].source_config_override).toEqual({ user: TYPED, ...then });
    } finally {
      await gate.query('ROLLBACK').catch(() => {});
      gate.release();
    }
  });

  /** A Google account with a key in place of the IMAP one, and a link that asks somebody to sign in to it. */
  const key = { subject: SAVED, serviceAccountKey: '{"client_email":"robot@example.org"}' };
  const theirs = { refreshToken: 'theirs', signedInAs: SAVED };
  const askedForASignIn = async (whose: 'a migration’s' | 'a person’s') => {
    await pool.query(`UPDATE connection SET kind = 'google', config = $2, secret_ref = $3 WHERE id = $1`, [SOURCE, JSON.stringify({ type: 'google', user: SAVED }), sealed(key)]);
    await pool.query('INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, $3)', [PERSON, TENANT, 'Kim']);
    await pool.query('INSERT INTO person_migration (person_id, mapping_id, tenant_id) VALUES ($1, $2, $3)', [PERSON, MAPPING, TENANT]);
    const [table, column, on] = whose === 'a person’s' ? ['person_link', 'person_id', PERSON] : ['mapping_link', 'mapping_id', MAPPING];
    await pool.query(
      `INSERT INTO ${table} (id, tenant_id, ${column}, purpose, secret_hash, created_by, expires_at) VALUES ($1, $2, $3, 'grant', 'x', 'somebody', now() + interval '1 day')`,
      [LINK, TENANT, on],
    );
  };
  const signsIn = (asTheApi: Pool, mappingIds: readonly string[]) =>
    storePersonGrant(asTheApi, { linkId: LINK, tenantId: TENANT, personId: PERSON, account: SAVED, mappingIds }, theirs);
  const withAnotherAddress = () =>
    put(`/api/connections/${SOURCE}/credentials`, { values: { username: TYPED, serviceAccountKey: key.serviceAccountKey } }).then((r) => r);

  it.each(['a migration’s', 'a person’s'] as const)('a sign-in through %s link that comes meanwhile waits, and is not kept for another address', async (whose) => {
    await askedForASignIn(whose);
    const gate = await pool.connect();
    const asTheApi = new Pool({ connectionString: process.env.APP_DATABASE_URL });
    try {
      await gate.query('BEGIN');
      await gate.query('LOCK TABLE audit_log IN SHARE MODE');
      const changing = withAnotherAddress();
      await somebodyWaits('insert into "audit_log"');
      const signingIn =
        whose === 'a person’s'
          ? signsIn(asTheApi, [MAPPING])
          : storeGrantedToken(asTheApi, { linkId: LINK, tenantId: TENANT, mappingId: MAPPING }, theirs);
      await somebodyWaits('"mailbox_mapping"');
      await gate.query('COMMIT');
      expect((await changing).body).toMatchObject({ rotated: true });
      expect(await signingIn).toMatchObject({ ok: false });
      const { rows } = await pool.query('SELECT source_secret_ref FROM mailbox_mapping WHERE id = $1', [MAPPING]);
      expect(rows).toEqual([{ source_secret_ref: null }]);
    } finally {
      await gate.query('ROLLBACK').catch(() => {});
      gate.release();
      await asTheApi.end();
      await pool.query('DELETE FROM person WHERE id = $1', [PERSON]);
    }
  });

  /** The same person, asked for the password of an account that has its login and none yet. */
  const askedForAPassword = async (kind: string, id: string) => {
    await askedForASignIn('a person’s');
    await pool.query('UPDATE connection SET kind = $2, config = $3, secret_ref = $4 WHERE id = $1', [
      id,
      kind,
      JSON.stringify({ type: kind, host: SERVER.host, port: 993, useSsl: true, user: SAVED }),
      sealed({ username: SAVED }),
    ]);
  };
  const typesIt = (asTheApi: Pool, role: 'source' | 'target', kind: string, id: string) =>
    storePersonPassword(
      asTheApi,
      { linkId: LINK, tenantId: TENANT, personId: PERSON, ref: accountRef(role, kind, id, SAVED) },
      { password: 'of the old address' },
    );

  it.each([
    ['source', 'imap', SOURCE],
    ['target', 'webdav', TARGET],
  ] as const)('nor is a password that a person types on their link meanwhile, for a %s of theirs', async (role, kind, id) => {
    await askedForAPassword(kind, id);
    const gate = await pool.connect();
    const asTheApi = new Pool({ connectionString: process.env.APP_DATABASE_URL });
    try {
      await gate.query('BEGIN');
      await gate.query('LOCK TABLE audit_log IN SHARE MODE');
      const changing = replace(id, TYPED).then((r) => r);
      await somebodyWaits('insert into "audit_log"');
      const typing = typesIt(asTheApi, role, kind, id);
      await somebodyWaits('for ');
      await gate.query('COMMIT');
      const changed = await changing;
      expect(changed.body, JSON.stringify(changed.body)).toMatchObject({ rotated: true });
      expect(await typing).toMatchObject({ ok: false, code: 'not_this_account' });
      const { rows } = await pool.query(
        'SELECT c.secret_ref, m.source_secret_ref FROM connection c, mailbox_mapping m WHERE c.id = $1 AND m.id = $2',
        [id, MAPPING],
      );
      expect(rows[0].source_secret_ref).toBeNull();
      expect(SecretStore.decryptCredentials(rows[0].secret_ref)).toMatchObject({ username: TYPED, password: 'the-new-password' });
    } finally {
      await gate.query('ROLLBACK').catch(() => {});
      gate.release();
      await asTheApi.end();
      await pool.query('DELETE FROM person WHERE id = $1', [PERSON]);
    }
  });

  it.each([
    ['source', 'imap', SOURCE, 'connected_by_the_person'],
    ['target', 'webdav', TARGET, 'changed_meanwhile'],
  ] as const)('and one they typed first, for a %s of theirs, is what the change finds', async (role, kind, id, error) => {
    await askedForAPassword(kind, id);
    const gate = await pool.connect();
    const asTheApi = new Pool({ connectionString: process.env.APP_DATABASE_URL });
    try {
      await gate.query('BEGIN');
      await gate.query('SELECT id FROM mailbox_mapping WHERE id = $1 FOR UPDATE', [MAPPING]);
      const typing = typesIt(asTheApi, role, kind, id);
      await somebodyWaits('"mailbox_mapping"');
      const changing = replace(id, TYPED).then((r) => r);
      await somebodyWaits('for ', 2);
      await gate.query('COMMIT');
      const [typed, changed] = await Promise.allSettled([typing, changing]);
      expect(typed).toMatchObject({ status: 'fulfilled', value: { ok: true } });
      expect(changed).toMatchObject({ status: 'fulfilled', value: { status: 409, body: { error } } });
    } finally {
      await gate.query('ROLLBACK').catch(() => {});
      gate.release();
      await asTheApi.end();
      await pool.query('DELETE FROM person WHERE id = $1', [PERSON]);
    }
  });

  it.each([
    ['the account they sign in to', false],
    ['the destination', true],
  ] as const)('a person with two migrations signs in while %s changes, and the two never wait for each other', async (_which, itStays) => {
    await askedForASignIn('a person’s');
    await pool.query(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, name, target_folder_prefix)
       VALUES ($1, $2, $3, $4, 'active', 'The second', 'Second')`,
      [SECOND, TENANT, SOURCE_BOX, TARGET_BOX],
    );
    await pool.query('INSERT INTO person_migration (person_id, mapping_id, tenant_id) VALUES ($1, $2, $3)', [PERSON, SECOND, TENANT]);
    const gate = await pool.connect();
    const asTheApi = new Pool({ connectionString: process.env.APP_DATABASE_URL });
    try {
      // The change takes the two by id and waits for the first, which is held
      // here. The page lists the second one first: a sign-in that took that one
      // and then waited for the first would have what the change needs next.
      await gate.query('BEGIN');
      await gate.query('SELECT id FROM mailbox_mapping WHERE id = $1 FOR UPDATE', [MAPPING]);
      const changing = itStays ? replace(TARGET, TYPED).then((r) => r) : withAnotherAddress();
      await somebodyWaits('"mailbox_mapping"');
      const signingIn = signsIn(asTheApi, [SECOND, MAPPING]);
      await somebodyWaits('"mailbox_mapping"', 2);
      await gate.query('COMMIT');
      const [changed, signedIn] = await Promise.allSettled([changing, signingIn]);
      expect(changed).toMatchObject({ status: 'fulfilled', value: { body: { rotated: true } } });
      expect(signedIn).toMatchObject({ status: 'fulfilled', value: { ok: itStays } });
      const { rows } = await pool.query('SELECT source_secret_ref FROM mailbox_mapping WHERE tenant_id = $1', [TENANT]);
      expect(rows.map((r) => r.source_secret_ref !== null)).toEqual([itStays, itStays]);
    } finally {
      await gate.query('ROLLBACK').catch(() => {});
      gate.release();
      await asTheApi.end();
      await pool.query('DELETE FROM person WHERE id = $1', [PERSON]);
    }
  });

  it.each([
    [
      'wrote its run row',
      'pass_running',
      (client: PoolClient) =>
        client.query(`INSERT INTO run (tenant_id, mapping_id, kind, status, started_at) VALUES ($1, $2, 'incremental', 'running', now())`, [TENANT, MAPPING]),
    ],
    ['copied its first item', 'address_not_changed', (client: PoolClient) => copied(client)],
  ] as const)('a pass that %s first is waited for, and seen', async (_what, code, writes) => {
    const pass = await pool.connect();
    try {
      await pass.query('BEGIN');
      await writes(pass);
      // Not to be seen yet: the change comes to the migration's row, and waits.
      const changing = replace(SOURCE, TYPED).then((r) => r);
      await somebodyWaits('from "mailbox_mapping"');
      await pass.query('COMMIT');
      const res = await changing;
      expect(res.status, JSON.stringify(res.body)).toBe(409);
      expect(res.body.error).toBe(code);
      expect(await everywhere()).toEqual(all(SAVED));
      expect(await recorded()).toEqual([
        { connectionId: SOURCE, side: 'source', kind: 'imap', accountStored: false, addressChanged: false },
      ]);
    } finally {
      await pass.query('ROLLBACK').catch(() => {});
      pass.release();
    }
  });

  it('a destination something was copied into keeps its login, and takes a new password for it', async () => {
    await copied(pool);
    const other = await replace(TARGET, TYPED);
    expect(other.status, JSON.stringify(other.body)).toBe(409);
    expect(other.body.error).toBe('address_not_changed');
    const secret = async () =>
      SecretStore.decryptCredentials((await pool.query('SELECT secret_ref FROM connection WHERE id = $1', [TARGET])).rows[0].secret_ref as string);
    expect(await secret()).toEqual({ username: SAVED, password: 'the-old-password' });

    const own = await replace(TARGET, SAVED);
    expect(own.body, JSON.stringify(own.body)).toMatchObject({ rotated: true });
    expect(await secret()).toMatchObject({ username: SAVED, password: 'the-new-password' });
  });
});
