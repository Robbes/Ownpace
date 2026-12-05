// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The password the baseline gives `app_user`, tried over a real PostgreSQL
 * server's port before and after the appliance starts on it
 * (`serving-role-password.ts`; the owner, 2026-12-05). The unit test of the
 * same name does it on PGlite, by the catalogue.
 *
 * The server is the one every integration test shares, and roles are the
 * server's: `afterAll` gives `app_user` its password back
 * (`__tests__/app-user-password-fixture.ts`).
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Client, Pool } from 'pg';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { start, type SelfhostHandle } from './index.ts';
import { BASELINE_APP_USER_PASSWORD, giveAppUserItsPasswordBack } from './__tests__/app-user-password-fixture.ts';

const ADMIN_URL = process.env.TEST_DATABASE_URL;
if (!ADMIN_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

// Its own database: the appliance migrates itself at start and must find an empty one.
const DB_NAME = `selfhost_role_password_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const dbUrl = new URL(ADMIN_URL);
dbUrl.pathname = `/${DB_NAME}`;
const PG_CONNECTION_STRING = dbUrl.toString();

let handle: SelfhostHandle | undefined;
let configDir: string | undefined;

/**
 * Sign in to this test's database as `app_user` with the baseline's password,
 * over the server's port: `true`, or the server's error code.
 */
async function signsIn(): Promise<true | string> {
  const url = new URL(PG_CONNECTION_STRING);
  url.username = 'app_user';
  url.password = BASELINE_APP_USER_PASSWORD;
  const client = new Client({ connectionString: url.toString() });
  try {
    await client.connect();
    const { rows } = await client.query<{ who: string }>('SELECT current_user AS who');
    expect(rows[0]!.who).toBe('app_user');
    return true;
  } catch (err) {
    return String((err as { code?: unknown }).code ?? err);
  } finally {
    await client.end().catch(() => undefined);
  }
}

beforeAll(async () => {
  const admin = new Pool({ connectionString: ADMIN_URL });
  try {
    await admin.query(`CREATE DATABASE ${DB_NAME}`);
    // The role as the baseline makes it, with its password: whichever file ran
    // first on this server, the appliance below finds what a fresh one would.
    await admin.query(
      `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user')
         THEN CREATE ROLE app_user LOGIN PASSWORD '${BASELINE_APP_USER_PASSWORD}'; END IF; END $$`,
    );
    await admin.query(`ALTER ROLE app_user PASSWORD '${BASELINE_APP_USER_PASSWORD}'`);
  } finally {
    await admin.end();
  }

  configDir = mkdtempSync(join(tmpdir(), 'ownpace-role-password-cfg-'));
  writeFileSync(
    join(configDir, 'mapping.json'),
    JSON.stringify({
      tenantId: '5e300000-e29b-41d4-a716-446655440001',
      mappingId: '5e300000-e29b-41d4-a716-446655440002',
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: {
        type: 'imap-oauth2',
        host: '127.0.0.1',
        port: 1,
        user: 'nobody@invalid',
        auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
      },
      target: {
        type: 'jmap',
        baseUrl: 'http://127.0.0.1:1',
        user: 'nobody@invalid',
        auth: { kind: 'basic', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
      },
      domains: {},
    }),
  );
  process.env.OPENMIG_TEST_NOPE = 'x';
}, 60_000);

afterAll(async () => {
  await handle?.stop();
  if (configDir) rmSync(configDir, { recursive: true, force: true });
  delete process.env.OPENMIG_TEST_NOPE;
  await giveAppUserItsPasswordBack(ADMIN_URL);
  // Cleanup only, after the appliance's pool is ended (as an-apply-pressed-after-cutover's says why).
  const cleanup = new Pool({ connectionString: ADMIN_URL });
  try {
    await cleanup.query(`DROP DATABASE IF EXISTS ${DB_NAME}`);
  } finally {
    await cleanup.end();
  }
});

describe("app_user's published password, over the database server's port", () => {
  it('signs in before the appliance starts', async () => {
    expect(await signsIn()).toBe(true);
  });

  it('is refused once the appliance has started, and the appliance serves as app_user', async () => {
    handle = await start({
      persistence: 'postgres',
      databaseUrl: PG_CONNECTION_STRING,
      configDir: configDir!,
      port: 0,
      host: '127.0.0.1',
    });
    // 28P01: invalid_password. The role is there; no password opens it.
    expect(await signsIn()).toBe('28P01');

    // A queue read is a tenant's read: under `withTenant`, SET LOCAL ROLE app_user.
    const res = await fetch(`http://127.0.0.1:${handle.port}/deletions`);
    expect(res.status).toBe(200);
  }, 180_000);
});
