// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT WAS WITHDRAWN STAYS SO AFTER THE WAY BACK (workplan 0134; 2026-12-24).
 *
 * The way back from the copy made before an update replaces the database with
 * the copy's, and `copy-before-update.sh since` writes what was erased or
 * withdrawn after the copy as SQL that does it again. It left out what somebody
 * takes back of a link: a link its sender withdrew worked again until it
 * expired, a recommendation let its reader in again, and the password a person
 * had removed from their destination was stored, and used, again. So was the
 * access to an old account that somebody had taken back and given again.
 *
 * The drill, on a real PostgreSQL, in a database of its own: people connect
 * their accounts and are sent links, by the functions the API's doors call; a
 * copy is made; Anna's links are withdrawn, she removes the password of her
 * destination, and Cleo takes back the access to their old account and gives it
 * again, by those functions too; the script itself writes the file, its
 * `docker` and `psql` stood in for by this process's own client; the database
 * is put back as the copy holds it; and the file is run as its owner. Then the
 * same doors are asked again.
 *
 * The copy is Postgres's own (`CREATE DATABASE … TEMPLATE`). The dump and the
 * `pg_restore` the runbook names are held by
 * `scripts/a-jobs-role-that-owns-only-its-queue.integration.test.ts` and, on the
 * stack, by `restore-drill.sh`; every case the file must tell apart is in
 * `scripts/one-copy-before-each-update.unit.test.ts`.
 */

process.env.SECRET_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import {
  expiryFromDays,
  issueMappingLink,
  pgDriver,
  readPathPhases,
  revokeMappingLink,
  runMigrations,
  verifyMappingLink,
  withSubject,
  withSubjectAndTenant,
  withTenant,
} from '@openmig/ledger';
import {
  checkGift,
  issuePersonLink,
  makeGift,
  revokeGift,
  revokePersonLink,
  runManagedMigrations,
  verifyPersonLink,
} from '@openmig/managed';
import { SecretStore } from '@openmig/core/secret-store';
import { annasRows, encrypted, setUpAnna } from '../__tests__/password-link-fixture.ts';
import { accountRef } from './migrations/person-grant-subject.ts';
import { storePersonGrant, storePersonPassword } from './migrations/person-grant-ending.ts';
import { readPersonView, withdrawPersonDestination, withdrawPersonGrant } from './person-progress.ts';

const ADMIN_URL = process.env.TEST_DATABASE_URL;
if (!ADMIN_URL) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration, or scripts/local-pg.sh up');

const COMPOSE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'deploy', 'compose');
/** The database in use, and the copy of it: this file's own, since the way back replaces one. */
const LIVE = `way_back_${randomBytes(4).toString('hex')}`;
const COPY = `${LIVE}_copy`;

const R = annasRows('01340024');
const id = (n: number) => R.tenant.replace(/01$/, String(n));
/** Bert's own new account, and the migration into it: he takes nothing back. */
const BERTS = { account: id(14), migration: id(33), ref: accountRef('target', 'jmap', id(14), 'bert@example.org') };
/** Cleo's own old account, copied into a new one whose password is the owner's. */
const CLEOS = { person: id(43), account: id(15), into: id(16), migration: id(34) };
/** Anna's own new account, at an address that is nobody's. */
const ANNAS_ADDRESS = 'anna@example.test';
const ANNAS_ACCOUNT = accountRef('target', 'soverin', R.soverin, ANNAS_ADDRESS);
const GIVER = 'pat';
/** Google, not reached: what is taken back here goes on working there. */
const OUT_OF_REACH = { revoke: ({ kind }: { kind: string }) => Promise.resolve({ kind, status: 'failed' as const, reason: 'Google was not reached' }) };

let admin: Pool;
/** The database's owner, as the script and the runbook connect; and the API's own role. */
let owner: Pool;
let app: Pool;
const temp = mkdtempSync(join(tmpdir(), 'the-way-back-'));

const urlOf = (db: string, user?: { name: string; password: string }): string => {
  const u = new URL(ADMIN_URL);
  u.pathname = `/${db}`;
  if (user) {
    u.username = user.name;
    u.password = user.password;
  }
  return u.toString();
};
const open = (): void => {
  owner = new Pool({ connectionString: urlOf(LIVE), max: 2 });
  app = new Pool({ connectionString: urlOf(LIVE, { name: 'app_user', password: 'app_password' }), max: 2 });
};
const close = async (): Promise<void> => {
  await app.end();
  await owner.end();
};

const link = (personId: string, purpose: 'grant' | 'view') =>
  withTenant(app, R.tenant, (db) =>
    issuePersonLink(db, { tenantId: R.tenant, personId, purpose, createdBy: GIVER, expiresAt: expiryFromDays(30) }),
  );
/** A person types the password of their own account on a new link. */
const connects = async (personId: string, ref: string, values: Record<string, string>): Promise<void> => {
  const sent = await link(personId, 'grant');
  const stored = await storePersonPassword(app, { linkId: sent.id, tenantId: R.tenant, personId, ref }, values);
  expect(stored, JSON.stringify(stored)).toMatchObject({ ok: true });
};
/** Cleo signs in to their old account on a new link. */
const signsIn = async (refreshToken: string): Promise<void> => {
  const sent = await link(CLEOS.person, 'grant');
  const stored = await storePersonGrant(
    app,
    { linkId: sent.id, tenantId: R.tenant, personId: CLEOS.person, account: 'cleo@example.test', mappingIds: [CLEOS.migration] },
    { refreshToken, signedInAs: 'cleo@example.test' },
  );
  expect(stored, JSON.stringify(stored)).toMatchObject({ ok: true, granted: [CLEOS.migration] });
};
const pageOf = async (personId: string, linkId: string) =>
  (await withTenant(app, R.tenant, (db) => readPersonView(db, { tenantId: R.tenant, personId, expiresAt: expiryFromDays(1), linkId })))!;
/** What the row of an account holds: its stored sign-in, opened, and its status. */
const accountOf = async (id: string) => {
  const { rows } = await owner.query<{ secret_ref: string | null; status: string }>('SELECT secret_ref, status FROM connection WHERE id = $1', [id]);
  return { signIn: rows[0]!.secret_ref === null ? null : SecretStore.decryptCredentials(rows[0]!.secret_ref), status: rows[0]!.status };
};
const heldSince = (mappingId: string) =>
  withTenant(app, R.tenant, async (db) => (await readPathPhases(db, R.tenant, mappingId))?.grantWithdrawnAt ?? null);
/** The access to the old account a person gave on their link, as a migration holds it. */
const accessOf = async (mappingId: string) => {
  const { rows } = await owner.query<{ ref: string | null }>('SELECT source_secret_ref AS ref FROM mailbox_mapping WHERE id = $1', [mappingId]);
  return rows[0]!.ref === null ? null : SecretStore.decryptCredentials(rows[0]!.ref);
};

/** Everything a run of the file could change, as one text a table. */
async function everyRow(): Promise<Record<string, unknown>> {
  const all: Record<string, unknown> = {};
  for (const table of ['connection', 'mailbox_mapping', 'mapping_link', 'person_link', 'gift', 'person_granted_connection', 'audit_log', 'tenant', 'person']) {
    all[table] = (await owner.query(`SELECT t::text AS row FROM ${table} AS t ORDER BY 1`)).rows;
  }
  return all;
}

/**
 * `copy-before-update.sh since`, run from a checkout of live beside a copy's
 * note, and the file it wrote. `docker exec … psql` is this file's own: a
 * client of the database that prints as `psql -At` does.
 */
function since(): string {
  const compose = join(temp, 'ownpace-live', 'deploy', 'compose');
  const copies = join(temp, 'home', '.persistent', 'ownpace-live', 'copy-before-update');
  const bin = join(temp, 'bin');
  for (const d of [compose, copies, bin]) mkdirSync(d, { recursive: true });
  for (const f of ['copy-before-update.sh', 'env-read.sh', 'stack-kind.sh', 'job-runner.sh', 'managed.yml']) {
    copyFileSync(join(COMPOSE_DIR, f), join(compose, f));
  }
  writeFileSync(join(compose, '.env'), `COMPOSE_PROJECT_NAME=ownpace-live\nSTACK_KIND=production\nPOSTGRES_USER=openmigrate\nPOSTGRES_DB=${LIVE}\n`);
  const taken = new Date(Date.now() - 3_600_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  writeFileSync(join(copies, 'copy-before-update.txt'), `taken=${taken}\nbefore=v0.0.2\nfrom=v0.0.1\n\nA copy for the drill.\n`);
  const executable = (name: string, text: string) => {
    writeFileSync(join(bin, name), text);
    chmodSync(join(bin, name), 0o755);
  };
  executable('docker', `#!/usr/bin/env bash\n[ "$1 $2 $3" = 'exec -i ownpace-live-db' ] || { echo "not this: $*" >&2; exit 98; }\nshift 3\nexport POSTGRES_USER=openmigrate\nexec "$@"\n`);
  executable(
    'psql',
    `#!${process.execPath}
const { Client } = require(${JSON.stringify(createRequire(import.meta.url).resolve('pg'))});
(async () => {
  if (!process.argv.includes(${JSON.stringify(LIVE)})) throw new Error('asked of another database: ' + process.argv.slice(2).join(' '));
  const client = new Client({ connectionString: process.env.DRILL_URL });
  await client.connect();
  await client.query('SET default_transaction_read_only = on');
  const { rows } = await client.query({ text: require('fs').readFileSync(0, 'utf8'), rowMode: 'array' });
  for (const row of rows) process.stdout.write(row.map((v) => (v === null ? '' : String(v))).join('|') + '\\n');
  await client.end();
})().catch((e) => { process.stderr.write('ERROR:  ' + e.message + '\\n'); process.exit(3); });
`,
  );
  const r = spawnSync('bash', [join(compose, 'copy-before-update.sh'), 'since'], {
    encoding: 'utf8',
    env: { PATH: `${bin}:${process.env.PATH ?? ''}`, HOME: join(temp, 'home'), DRILL_URL: urlOf(LIVE), LANG: 'C' },
  });
  expect(r.status, `${r.stdout}${r.stderr}`).toBe(0);
  const written = readdirSync(copies).filter((f) => f.startsWith('since-the-copy-'));
  expect(written).toHaveLength(1);
  return readFileSync(join(copies, written[0]!), 'utf8');
}

beforeAll(async () => {
  admin = new Pool({ connectionString: ADMIN_URL, max: 1 });
  await admin.query(`CREATE DATABASE ${LIVE}`);
  open();
  const driver = pgDriver(owner);
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await setUpAnna(driver, R);
  await owner.query(`UPDATE connection SET config = config || jsonb_build_object('user', $2::text) WHERE id = $1`, [R.soverin, ANNAS_ADDRESS]);
  // Two more people, saved as the owner saves an account for somebody: by its address.
  await owner.query(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, 'Cleo')`, [CLEOS.person, R.tenant]);
  const box = (account: string) => account.replace(/00(\d\d)$/, '02$1');
  for (const [account, role, kind, user, status, signIn] of [
    [BERTS.account, 'target', 'jmap', 'bert@example.org', 'error', { username: 'bert@example.org' }],
    [CLEOS.account, 'source', 'google', 'cleo@example.test', 'error', null],
    [CLEOS.into, 'target', 'jmap', 'cleo@example.org', 'connected', { username: 'cleo@example.org', password: 'the-owners-own' }],
  ] as const) {
    await owner.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref) VALUES ($1, $2, $3, $4, 'c', $5::jsonb, $6, $7)`,
      [account, R.tenant, role, kind, JSON.stringify({ host: 'jmap.example.org', user }), status, signIn && encrypted(signIn)],
    );
    await owner.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1, $2, $3, 'user', $4)`, [box(account), R.tenant, account, user]);
  }
  for (const [migration, from, into, person] of [
    [BERTS.migration, R.oldMail, BERTS.account, R.bert],
    [CLEOS.migration, CLEOS.account, CLEOS.into, CLEOS.person],
  ] as const) {
    await owner.query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status) VALUES ($1, $2, $3, $4, 'active')`, [
      migration,
      R.tenant,
      box(from),
      box(into),
    ]);
    await owner.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [R.tenant, migration]);
    await owner.query('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1, $2, $3)', [migration, person, R.tenant]);
  }
}, 180_000);

afterAll(async () => {
  // Without FORCE: each pool above is ended, and Postgres waits for its connections to be gone.
  await close();
  await admin.query(`DROP DATABASE IF EXISTS ${LIVE}`);
  await admin.query(`DROP DATABASE IF EXISTS ${COPY}`);
  await admin.end();
  rmSync(temp, { recursive: true, force: true });
}, 60_000);

describe('the way back from the copy, drilled on a real PostgreSQL (0134)', () => {
  it('a copy, the withdrawals, the way back and the file: no withdrawn link opens, no removed password is there, and a second run changes nothing', async () => {
    // Before the copy: three people connect their accounts, and links and a recommendation go out.
    await connects(R.anna, ANNAS_ACCOUNT, { username: ANNAS_ADDRESS, password: 'annas-own-password' });
    await connects(R.bert, BERTS.ref, { password: 'berts-own-password' });
    await signsIn('the-access-cleo-took-back');
    const cleosPage = await link(CLEOS.person, 'view');
    const progress = await link(R.anna, 'view');
    const annas = await link(R.anna, 'grant');
    const berts = await link(R.bert, 'grant');
    const migrations = await withTenant(app, R.tenant, (db) =>
      issueMappingLink(db, { tenantId: R.tenant, mappingId: R.icloudToSoverin, purpose: 'view', createdBy: GIVER, expiresAt: expiryFromDays(30) }),
    );
    const made = await withSubjectAndTenant(app, GIVER, R.tenant, (db) =>
      makeGift(db, { tenantId: R.tenant, giverUserId: GIVER, locale: 'nl', duringTheAlpha: false }),
    );
    if (made.kind !== 'made') throw new Error(`the recommendation was not made: ${made.kind}`);

    /** What each door says of what was sent out: whether it opens. */
    const opens = async () => ({
      annas: (await verifyPersonLink(app, annas.token, { purpose: 'grant' })).ok,
      progress: (await verifyPersonLink(app, progress.token, { purpose: 'view' })).ok,
      migrations: (await verifyMappingLink(app, migrations.token, { purpose: 'view' })).ok,
      recommendation: (await checkGift(app, made.code)).kind,
      berts: (await verifyPersonLink(app, berts.token, { purpose: 'grant' })).ok,
    });
    const everything = await opens();
    expect(everything).toMatchObject({ annas: true, progress: true, migrations: true, berts: true });

    // THE COPY.
    await close();
    await admin.query(`CREATE DATABASE ${COPY} TEMPLATE ${LIVE}`);
    open();

    // AFTER IT, by the functions the doors call.
    const [soverin] = (await pageOf(R.anna, progress.id)).destinations!;
    expect(await withdrawPersonDestination(app, { tenantId: R.tenant, personId: R.anna, linkId: progress.id }, soverin!.ref)).toMatchObject({ ok: true });
    const [old] = (await pageOf(CLEOS.person, cleosPage.id)).accounts;
    expect(
      await withdrawPersonGrant(app, { tenantId: R.tenant, personId: CLEOS.person, linkId: cleosPage.id }, old!.ref, OUT_OF_REACH),
    ).toMatchObject({ ok: true, withdrawal: { atGoogle: 'not_confirmed' } });
    const cleosAt = await heldSince(CLEOS.migration);
    await signsIn('the-access-cleo-gave-again');
    expect(await heldSince(CLEOS.migration)).toBeNull();
    expect(await withTenant(app, R.tenant, (db) => revokePersonLink(db, { tenantId: R.tenant, personId: R.anna, linkId: annas.id }))).toBe(true);
    expect(await withTenant(app, R.tenant, (db) => revokePersonLink(db, { tenantId: R.tenant, personId: R.anna, linkId: progress.id }))).toBe(true);
    expect(await withTenant(app, R.tenant, (db) => revokeMappingLink(db, { tenantId: R.tenant, linkId: migrations.id }))).toBe(true);
    expect(await withSubject(app, GIVER, (db) => revokeGift(db, made.id, GIVER))).toBe('revoked');
    const withdrawn = await opens();
    expect(withdrawn).toMatchObject({ annas: false, progress: false, migrations: false, berts: true });
    expect(withdrawn.recommendation).not.toBe(everything.recommendation);
    const removedAt = await heldSince(R.oldMailToSoverin);
    expect(removedAt).not.toBeNull();

    // THE WAY BACK: what changed is written down first, and then the copy takes the database's place.
    const file = since();
    expect(file, 'the file holds a stored sign-in').not.toMatch(/ciphertext|password-of|own-password|@soverin\.net|@example\.net/);
    await close();
    await admin.query(`DROP DATABASE ${LIVE}`);
    await admin.query(`CREATE DATABASE ${LIVE} TEMPLATE ${COPY}`);
    open();
    // Without the file, all of it is back.
    expect(await opens()).toEqual(everything);
    expect((await accountOf(R.soverin)).signIn).toMatchObject({ password: 'annas-own-password' });
    expect(await accessOf(CLEOS.migration)).toMatchObject({ refreshToken: 'the-access-cleo-took-back' });

    // THE FILE, run whole as the runbook runs it.
    await owner.query(file);
    expect(await opens(), 'something withdrawn after the copy opens again').toEqual(withdrawn);
    expect(await accountOf(R.soverin), 'a password removed after the copy is back').toEqual({ signIn: null, status: 'error' });
    for (const m of [R.icloudToSoverin, R.oldMailToSoverin]) expect(await heldSince(m), m).not.toBeNull();
    expect(await accessOf(CLEOS.migration), 'access withdrawn after the copy is back, with the newer one lost').toBeNull();
    // Each from the moment it was removed, as the removal's own line in the audit log says it.
    for (const [migration, at] of [
      [R.oldMailToSoverin, removedAt!],
      [CLEOS.migration, cleosAt!],
    ] as const) {
      expect(Math.abs((await heldSince(migration))!.getTime() - at.getTime())).toBeLessThan(5_000);
    }
    // Anna's page: the account is not hers to remove a password from, and what stopped is the destination.
    const page = await pageOf(R.anna, progress.id);
    expect(page.destinations).toEqual([]);
    expect(page.migrations.map((m) => m.stopped)).toEqual([
      expect.objectContaining({ what: 'destination', destination: 'soverin' }),
      expect.objectContaining({ what: 'destination', destination: 'soverin' }),
    ]);
    // Bert took nothing back, and nothing of his changed; nor did the owner's own password.
    expect((await accountOf(BERTS.account)).signIn).toMatchObject({ password: 'berts-own-password' });
    expect(await heldSince(BERTS.migration)).toBeNull();
    expect((await accountOf(CLEOS.into)).signIn).toMatchObject({ password: 'the-owners-own' });

    // A second time changes nothing.
    const once = await everyRow();
    await owner.query(file);
    expect(await everyRow()).toEqual(once);

    // And no account is lost: a new link connects it again, and copying may go on.
    await connects(R.anna, ANNAS_ACCOUNT, { username: ANNAS_ADDRESS, password: 'annas-new-password' });
    expect(await accountOf(R.soverin)).toEqual({ signIn: { username: ANNAS_ADDRESS, password: 'annas-new-password' }, status: 'connected' });
    expect(await heldSince(R.oldMailToSoverin)).toBeNull();
    await signsIn('the-access-cleo-gave-again');
    expect(await heldSince(CLEOS.migration)).toBeNull();
  }, 180_000);
});
