// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REMOVAL THE APPLIANCE COULD NOT WRITE DOWN, OVER ITS OWN HTTP (ADR-0024;
 * 2026-12-24).
 *
 * The appliance answers a press at once: it removes the copy, and then writes
 * that on the item's row. With its database out of space the first went through
 * and the second did not, and the press answered a fault as if nothing had
 * happened. The next press met a mail server that could only say that the mail
 * was not there, and answered that nothing had been changed.
 *
 * This boots the appliance against a real PostgreSQL whose `item` table refuses
 * the one write that records a removal, as one that is full does. The new mail
 * server is stood in for, by its writer's own answers. The press says that the
 * copy was removed and is not written down yet; the next one, with the database
 * taking writes again, writes it down and removes nothing more.
 *
 * UUID namespace 0024a5e0 for this file.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Pool } from 'pg';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RemovalResult } from '@openmig/shared';
import { start, type SelfhostHandle } from './index.ts';
import { uuidFromString } from './config-dir.ts';
import { giveAppUserItsPasswordBack } from './__tests__/app-user-password-fixture.ts';

/** The new mail server: the messages that are there, and those that were removed. */
const newServer = vi.hoisted(() => ({ there: new Set<string>(), removed: [] as string[] }));

vi.mock('@openmig/connectors', async (importOriginal) => {
  const real = await importOriginal<typeof import('@openmig/connectors')>();
  return {
    ...real,
    ImapFlowDavMailTarget: class {
      removeItem(uid: string, options?: { goneCounts?: boolean }): Promise<RemovalResult> {
        if (newServer.there.delete(uid)) {
          newServer.removed.push(uid);
          return Promise.resolve({ kind: 'binned' });
        }
        return Promise.resolve(options?.goneCounts === true ? { kind: 'binned' } : {});
      }
      close(): Promise<void> {
        return Promise.resolve();
      }
    },
  };
});

const ADMIN_URL = process.env.TEST_DATABASE_URL;
if (!ADMIN_URL) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

// Its own database: the appliance migrates itself at startup and must find an empty one.
const DB_NAME = `selfhost_not_written_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const dbUrl = new URL(ADMIN_URL);
dbUrl.pathname = `/${DB_NAME}`;

const TENANT_ID = '0024a5e0-e29b-41d4-a716-446655440001';
const MAPPING_ID = '0024a5e0-e29b-41d4-a716-446655440002';
const LEDGER_MAPPING_ID = uuidFromString(`${TENANT_ID}:mapping:${MAPPING_ID}`);
const MAIL = 'c'.repeat(64);
const MOVED_BY_ITS_OWNER = 'd'.repeat(64);

let handle: SelfhostHandle;
let pool: Pool;
let base: string;
let configDir: string;

const press = async (hash: string) => {
  const res = await fetch(`${base}/mappings/${MAPPING_ID}/deletions/${hash}/apply`, { method: 'POST' });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};
const statusOf = async (hash: string) =>
  (await pool.query<{ status: string }>('SELECT status FROM item WHERE natural_key_hash = $1', [hash])).rows[0]!.status;

beforeAll(async () => {
  const admin = new Pool({ connectionString: ADMIN_URL });
  try {
    await admin.query(`CREATE DATABASE ${DB_NAME}`);
  } finally {
    await admin.end();
  }
  pool = new Pool({ connectionString: dbUrl.toString() });
  configDir = mkdtempSync(join(tmpdir(), 'ownpace-not-written-cfg-'));
  writeFileSync(
    join(configDir, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT_ID,
      mappingId: MAPPING_ID,
      // 31 February: a valid cron that never fires. Nothing may sync here.
      schedule: { cron: '0 5 31 2 *' },
      source: {
        type: 'imap-oauth2',
        host: '127.0.0.1',
        port: 1,
        user: 'nobody@invalid',
        auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOT_WRITTEN' },
      },
      target: {
        type: 'imap-dav',
        host: '127.0.0.1',
        port: 1,
        user: 'nobody@invalid',
        auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOT_WRITTEN' },
      },
      domains: {},
    }),
  );
  process.env.OPENMIG_TEST_NOT_WRITTEN = 'x';
  handle = await start({
    persistence: 'postgres',
    databaseUrl: dbUrl.toString(),
    configDir,
    port: 0,
    host: '127.0.0.1',
  });
  base = `http://127.0.0.1:${handle.port}`;
  for (const [hash, uid] of [
    [MAIL, '7'],
    [MOVED_BY_ITS_OWNER, '8'],
  ]) {
    await pool.query(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status,
                         content_hash, target_ref, target_version, deletion_reported_at)
       VALUES ($1, $2, 'email', 'INBOX', $3, $3, 'copied', 'h', jsonb_build_object('id', $4::text), '42', now())`,
      [TENANT_ID, LEDGER_MAPPING_ID, hash, uid],
    );
  }
  newServer.there.add('7');
}, 180_000);

afterAll(async () => {
  await handle?.stop();
  await pool?.end();
  if (configDir) rmSync(configDir, { recursive: true, force: true });
  delete process.env.OPENMIG_TEST_NOT_WRITTEN;
  // The appliance cleared app_user's password on this shared server at its start.
  await giveAppUserItsPasswordBack(ADMIN_URL);
  // Without FORCE: the appliance's pool and ours are ended above, and Postgres waits for their connections to go.
  const cleanup = new Pool({ connectionString: ADMIN_URL });
  try {
    await cleanup.query(`DROP DATABASE IF EXISTS ${DB_NAME}`);
  } finally {
    await cleanup.end();
  }
}, 60_000);

describe("the appliance's delete, when its own database cannot write it down", () => {
  it('says that the copy was removed and is not written down yet, and the next press only writes it down', async () => {
    await pool.query(`
      CREATE FUNCTION no_room() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'could not extend file: No space left on device' USING ERRCODE = 'disk_full'; END $$;
      CREATE TRIGGER no_room BEFORE UPDATE ON item FOR EACH ROW WHEN (NEW.deletion_applied_at IS NOT NULL) EXECUTE FUNCTION no_room();`);

    const first = await press(MAIL);
    expect(first.status).toBe(500);
    expect(first.body).toEqual({
      error: 'removed_record_pending',
      message: expect.stringMatching(/^The copy was removed from the new account\..*Delete it here once more later/s),
    });
    expect(newServer.removed).toEqual(['7']);
    expect(await statusOf(MAIL)).toBe('copied');

    await pool.query('DROP TRIGGER no_room ON item');
    const next = await press(MAIL);
    expect(next.status, JSON.stringify(next.body)).toBe(200);
    expect(next.body).toMatchObject({ status: 'ok', action: 'apply', kind: 'binned' });
    expect(newServer.removed, 'removed a second time').toEqual(['7']);
    expect(await statusOf(MAIL)).toBe('tombstoned');
  }, 90_000);

  it('does not take a mail its owner moved there for one it removed', async () => {
    const answer = await press(MOVED_BY_ITS_OWNER);
    expect([answer.status, answer.body.error]).toEqual([403, 'target_cannot_remove']);
    expect(await statusOf(MOVED_BY_ITS_OWNER)).toBe('copied');
  }, 60_000);
});
