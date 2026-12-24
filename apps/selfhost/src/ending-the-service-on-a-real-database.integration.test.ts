// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ENDING THE SERVICE ON THE APPLIANCE, against a real PostgreSQL (workplan 0085
 * T9; what it says and how it ends are of alpha.26 and alpha.27).
 *
 * `forget-me` is what an operator runs before they delete the disk, and its
 * last line is what they go by: *Done*, *NOT DONE* or *WITHOUT THE DATA*. The
 * unit tests give it a database made for them. Here the appliance itself made
 * the database, the command runs as the process `pnpm --filter @openmig/selfhost
 * forget-me` starts, and PostgreSQL answers in its own words:
 *
 *  1. The data is there: *Done*, exit 0, with where to remove what only the
 *     operator can. Nothing of the data is gone, and a dry run ends the same.
 *  2. A mapping reads Google and its token is not set: *NOT DONE*, exit 1.
 *  3. After the wipe, *WITHOUT THE DATA*, exit 2: nothing answers at the
 *     address, or a database of that name was made again and is empty.
 *  4. The server answers and refuses: exit 1, and nothing was withdrawn.
 *
 * NO TOKEN IS SET, SO GOOGLE IS NEVER ASKED: each run gets the environment
 * written below and nothing of this process's own.
 *
 * UUID family: `00850009-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { start } from './index.ts';
import { giveAppUserItsPasswordBack } from './__tests__/app-user-password-fixture.ts';

const ADMIN_URL = process.env.TEST_DATABASE_URL;
if (!ADMIN_URL) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Integration tests require Testcontainers to be running. ' +
      'Run: pnpm test:integration',
  );
}

const P = '00850009-e29b-41d4-a716-4466554400';
const FORGET_ME = fileURLToPath(new URL('./forget-me.ts', import.meta.url));

/** The appliance's database, and one of its own name made again after a wipe. Never the shared one. */
const RUN = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const ITS_DATABASE = `ending_${RUN}`;
const MADE_AGAIN = `ending_${RUN}_made_again`;
const urlOf = (database: string): string => {
  const url = new URL(ADMIN_URL);
  url.pathname = `/${database}`;
  return url.toString();
};

const MAIL_BY_PASSWORD = {
  type: 'imap-oauth2',
  host: '127.0.0.1',
  port: 1,
  user: 'nobody@example.invalid',
  auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
};
const MAIL_AT_GOOGLE = { type: 'gmail', user: 'nobody@example.invalid' };

interface Ending {
  readonly code: number;
  readonly said: string;
}

describe('ending the service on the appliance (real PostgreSQL)', () => {
  const dirs: string[] = [];
  /** A directory with one mapping file, reading `source`. */
  function mappingFiles(source: object): string {
    const dir = mkdtempSync(join(tmpdir(), 'ownpace-ending-cfg-'));
    dirs.push(dir);
    writeFileSync(
      join(dir, 'mapping.json'),
      JSON.stringify({
        tenantId: `${P}01`,
        mappingId: `${P}02`,
        // 31 February: a valid cron that never fires, so nothing is copied.
        schedule: { cron: '0 5 31 2 *' },
        source,
        target: {
          type: 'jmap',
          baseUrl: 'http://127.0.0.1:1',
          user: 'nobody@example.invalid',
          auth: { kind: 'basic', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
        },
        domains: {},
      }),
    );
    return dir;
  }

  /** `forget-me` as its own process, with this environment and no other. */
  function forgetMe(databaseUrl: string, configDir: string, ...args: string[]): Promise<Ending> {
    return new Promise((resolve) => {
      execFile(
        process.execPath,
        [FORGET_ME, ...args],
        { env: { PATH: process.env.PATH, DATABASE_URL: databaseUrl, CONFIG_DIR: configDir }, timeout: 60_000 },
        (err, stdout, stderr) =>
          resolve({ code: err === null ? 0 : typeof err.code === 'number' ? err.code : -1, said: `${stdout}\n${stderr}` }),
      );
    });
  }

  const admin = new Pool({ connectionString: ADMIN_URL });
  let itsFiles = '';

  /** The organisations and accounts the database holds. */
  async function held(): Promise<unknown[]> {
    const its = new Pool({ connectionString: urlOf(ITS_DATABASE) });
    try {
      return (await its.query('SELECT t.name, c.role, c.kind, c.secret_ref FROM tenant t JOIN connection c ON c.tenant_id = t.id ORDER BY c.role')).rows;
    } finally {
      await its.end();
    }
  }

  beforeAll(async () => {
    await admin.query(`CREATE DATABASE ${ITS_DATABASE}`);
    await admin.query(`CREATE DATABASE ${MADE_AGAIN}`);
    itsFiles = mappingFiles(MAIL_BY_PASSWORD);
    const appliance = await start({
      persistence: 'postgres',
      databaseUrl: urlOf(ITS_DATABASE),
      configDir: itsFiles,
      port: 0,
      host: '127.0.0.1',
    });
    await appliance.stop();
  }, 120_000);

  afterAll(async () => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
    // The appliance cleared app_user's password on this shared server at its start.
    await giveAppUserItsPasswordBack(ADMIN_URL);
    for (const database of [ITS_DATABASE, MADE_AGAIN]) await admin.query(`DROP DATABASE IF EXISTS ${database}`);
    await admin.end();
  }, 60_000);

  it('Done: it read what the appliance keeps, says what only the operator can remove, and deletes nothing', async () => {
    const before = await held();
    expect(before).toHaveLength(2);

    const dry = await forgetMe(urlOf(ITS_DATABASE), itsFiles, '--dry-run');
    expect(dry.code, dry.said).toBe(0);
    expect(dry.said).toContain('Dry run complete. Nothing was revoked. Re-run without --dry-run');

    const { code, said } = await forgetMe(urlOf(ITS_DATABASE), itsFiles);
    expect(code, said).toBe(0);
    expect(said).toContain('credentials kept in the database');
    expect(said).toContain('0 revoked, 0 not supported by the provider, 0 failed, 2 had nothing stored');
    expect(said).toContain('Only you can remove these');
    expect(said).toContain('Done. You may now delete the data');

    expect(await held()).toEqual(before);
  }, 120_000);

  it('NOT DONE: a mapping reads Google, and its token is not set where the command runs', async () => {
    const { code, said } = await forgetMe(urlOf(ITS_DATABASE), mappingFiles(MAIL_AT_GOOGLE));
    expect(code, said).toBe(1);
    expect(said).toMatch(/GOOGLE_MAIL_REFRESH_TOKEN \(gmail\): failed/);
    expect(said).toContain('NOT DONE. 1 of the credentials above could not be withdrawn');
    expect(said).toContain('Do not delete the data yet.');
    expect(said).not.toContain('You may now delete the data');
  }, 120_000);

  it.each([
    ['nothing answers at the address', 'postgresql://nobody@127.0.0.1:1/gone', 'The database could not be reached'],
    ['its database was made again, and is empty', urlOf(MADE_AGAIN), "The database holds none of the appliance's tables."],
  ])('WITHOUT THE DATA, after the wipe: %s', async (_what, url, why) => {
    const { code, said } = await forgetMe(url, itsFiles);
    expect(code, said).toBe(2);
    expect(said).toContain(why);
    expect(said).toContain('Only you can remove these');
    expect(said).toContain('WITHOUT THE DATA.');
    expect(said).not.toContain('You may now delete the data');
  }, 120_000);

  it('a server that answers and refuses stops it before anything is withdrawn', async () => {
    const { code, said } = await forgetMe(urlOf(`${ITS_DATABASE}_no_such`), itsFiles);
    expect(code, said).toBe(1);
    expect(said).toContain('The database answered, and refused the connection');
    expect(said).toContain('Nothing has been withdrawn.');
    expect(said).not.toContain('Only you can remove these');
  }, 120_000);
});
