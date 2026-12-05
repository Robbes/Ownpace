// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The password the baseline gives `app_user`, which nobody signs in with on an
 * appliance, cleared at every start (`serving-role-password.ts`; the owner,
 * 2026-12-05). On PGlite, in this process: the role's password as the
 * catalogue holds it before and after, the appliance still serving as
 * `app_user` with it cleared, and a server that refuses the statement. The
 * same on a real PostgreSQL server, signing in over its port, is
 * `a-password-nobody-signs-in-with.integration.test.ts`.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPgliteDb, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { start, type SelfhostHandle } from './index.ts';
import { CLEAR_SERVING_ROLE_PASSWORD, clearServingRolePassword } from './serving-role-password.ts';

const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

let handle: SelfhostHandle | undefined;
afterAll(async () => {
  await handle?.stop();
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

/** Whether `app_user` has a password, read where PostgreSQL keeps it (PGlite runs as a superuser). */
async function hasPassword(driver: LedgerDriver): Promise<boolean> {
  const conn = await driver.acquire();
  try {
    const { rows } = await conn.query<{ set: boolean }>(
      `SELECT rolpassword IS NOT NULL AS set FROM pg_authid WHERE rolname = 'app_user'`,
    );
    expect(rows, 'app_user exists').toHaveLength(1);
    return rows[0]!.set;
  } finally {
    conn.release();
  }
}

function writeMapping(configDir: string): void {
  writeFileSync(
    join(configDir, 'mapping.json'),
    JSON.stringify({
      tenantId: '00000000-0000-4000-8000-0000000000ab',
      mappingId: '11111111-1111-4111-8111-1111111111ab',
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
}

describe('app_user has no password on an appliance', () => {
  it('the baseline gives it one, the clearing takes it away, and SET ROLE still works', async () => {
    const made = await createPgliteDb({ role: 'app_user' });
    try {
      await runMigrations({ driver: made.driver });
      expect(await hasPassword(made.driver), 'the baseline sets the published password').toBe(true);

      const warned: string[] = [];
      expect(await clearServingRolePassword(made.driver, (line) => warned.push(line))).toBe(true);
      expect(warned).toEqual([]);
      expect(await hasPassword(made.driver)).toBe(false);
      // Again, as every start does: nothing to clear is not an error.
      expect(await clearServingRolePassword(made.driver, (line) => warned.push(line))).toBe(true);
      expect(warned).toEqual([]);

      // What the appliance does with the role, and the only thing: drop to it in a transaction.
      const conn = await made.driver.acquire();
      try {
        await conn.query('BEGIN');
        await conn.query('SET LOCAL ROLE app_user');
        const { rows } = await conn.query<{ who: string }>('SELECT current_user AS who');
        await conn.query('COMMIT');
        expect(rows[0]!.who).toBe('app_user');
      } finally {
        conn.release();
      }
    } finally {
      await made.close();
    }
  }, 120_000);

  it('the appliance clears it at start, before it serves, and serves as app_user', async () => {
    const dataDir = tempDir('ownpace-pglite-');
    const configDir = tempDir('ownpace-cfg-');
    writeMapping(configDir);
    process.env.OPENMIG_TEST_NOPE = 'x';

    // An appliance's database as its start migrates it: with the published password.
    const before = await createPgliteDb({ dataDir, role: 'app_user' });
    try {
      await runMigrations({ driver: before.driver });
      expect(await hasPassword(before.driver)).toBe(true);
    } finally {
      await before.close();
    }

    handle = await start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir, port: 0, host: '127.0.0.1' });
    // A queue read is a tenant's read: under `withTenant`, as app_user, under its policies.
    const res = await fetch(`http://127.0.0.1:${handle.port}/deletions`);
    expect(res.status).toBe(200);
    await handle.stop();
    handle = undefined;

    const after = await createPgliteDb({ dataDir, role: 'app_user' });
    try {
      expect(await hasPassword(after.driver), 'cleared by the start').toBe(false);
    } finally {
      await after.close();
    }
  }, 180_000);

  it('a server that refuses the statement: the start goes on, and says what to run', async () => {
    const refusing = {
      acquire: async () => ({
        query: async () => {
          throw new Error('permission denied to alter role');
        },
        release: () => undefined,
      }),
    } as unknown as Pick<LedgerDriver, 'acquire'>;
    const warned: string[] = [];
    expect(await clearServingRolePassword(refusing, (line) => warned.push(line))).toBe(false);
    expect(warned).toHaveLength(1);
    expect(warned[0]).toContain('permission denied to alter role');
    expect(warned[0]).toContain(`${CLEAR_SERVING_ROLE_PASSWORD};`);
  });
});
