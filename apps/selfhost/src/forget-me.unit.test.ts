// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The appliance's end-of-service helper (workplan 0085 T9).
 *
 * The behaviour worth pinning is the refusal. `docker compose down -v` destroys
 * our copy of a credential and leaves the grant it authenticates with fully
 * alive — so an operator who wipes first has permanently lost the ability to
 * revoke through us. At that point the only useful thing to say is what has
 * been lost and where to go by hand, and the one genuinely harmful thing would
 * be a tidy summary of zero connections that reads as "nothing to do".
 *
 * AND THE TOKENS THE APPLIANCE ACTUALLY HOLDS (an outside, read-only check of
 * 2026-12-01, RSK-01 F1). The appliance keeps its Google refresh tokens in its
 * ENVIRONMENT — `GOOGLE_MAIL_REFRESH_TOKEN`, `GOOGLE_REFRESH_TOKEN` and the two
 * DAV ones — and never in the database, while this command read only the
 * database. So it withdrew nothing, told the operator "had nothing stored",
 * built its list of what only they can remove from the two connection kinds the
 * appliance writes whatever the source is (`imap`, `jmap`), so a Google source
 * got mail-password advice and no word about Google, and then said "Done. You
 * may now delete the data", with exit 0 even when an outcome had failed. The
 * cases below pin the other way round: the environment's tokens go to the
 * revoker, the list comes from the mapping files, and a failure is NOT DONE.
 *
 * AND AFTER A WIPE (0006 §X F1, left as it was in alpha.26). `docker compose
 * down -v` takes the database and leaves `.env` and the mapping files, so the
 * tokens it withdraws still work at Google and are still where it reads them.
 * Run then, it refused and withdrew nothing. It now withdraws them as it does
 * before a wipe, says what it could not read and why, lists what only the
 * operator can remove from the mapping files where they survive and from every
 * provider where they do not, and never says Done: exit 2, or NOT DONE (1)
 * over a failure. It never makes a database where there is none.
 *
 * AND WHAT IT TELLS AN OWNER TO DO NEXT (2026-12-24). The page on ending the
 * service was followed to the letter on a standard appliance, and could not
 * be: the command was in no image. Now that the image carries it, its own
 * sentences are what an owner reads there: who has the database open and the
 * command that stops it, the command that deletes the data, and what a
 * compose file left out looks like. They are held to the page's own commands.
 */

import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { HoldPgliteLockOptions } from '@openmig/ledger';

const revokeStoredCredentials = vi.fn();
vi.mock('@openmig/orchestration/revoke-stored-credentials', () => ({
  revokeStoredCredentials: (...args: unknown[]) => revokeStoredCredentials(...args),
}));

const rowsByQuery = { tenants: [] as unknown[] };
/** How the storage answers: a connection it cannot make, or a tenant query that fails. */
const storage = { acquireError: null as Error | null, tenantQueryError: null as Error | null };
const released = { count: 0 };
const closed = { count: 0 };
const queries: string[] = [];

/** One fake driver for both backends: the same connection, the same answers. */
const fakeDriver = () => ({
  acquire: () =>
    storage.acquireError
      ? Promise.reject(storage.acquireError)
      : Promise.resolve({
          query: (text: string) => {
            queries.push(text);
            if (text.includes('FROM tenant') && storage.tenantQueryError) {
              return Promise.reject(storage.tenantQueryError);
            }
            return Promise.resolve({ rows: text.includes('FROM tenant') ? rowsByQuery.tenants : [] });
          },
          release: () => {
            released.count++;
          },
        }),
});

/** The PGlite opener, counted: one call where there is no database would make one. */
const createPgliteDb = vi.fn();

/**
 * What the lock is given beside what the command gives it, and what taking it fails with: the real
 * lock waits over a minute for another container's.
 */
const theLock = { options: {} as HoldPgliteLockOptions, error: null as Error | null };

vi.mock('@openmig/ledger', async (importOriginal) => {
  const real = await importOriginal<typeof import('@openmig/ledger')>();
  return {
    ...real,
    createPgDb: () => ({
      $pool: {},
      close: () => {
        closed.count++;
        return Promise.resolve();
      },
    }),
    pgDriver: () => fakeDriver(),
    createPgliteDb: (...args: unknown[]) => createPgliteDb(...args),
    holdPgliteLock: (path: string, options: HoldPgliteLockOptions) =>
      theLock.error ? Promise.reject(theLock.error) : real.holdPgliteLock(path, { ...options, ...theLock.options }),
  };
});

/** What the real revoker is handed. Google is never called from a unit test. */
const revoke = vi.fn();
vi.mock('@openmig/connectors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/connectors')>()),
  HttpTokenRevoker: class {
    revoke(input: unknown) {
      return revoke(input);
    }
  },
}));

const TENANT = '00000000-0000-4000-8000-0000000000f1';
const MAIL_TOKEN = '1//a-mail-token-the-output-must-never-show';
const DRIVE_TOKEN = '1//a-drive-token-the-output-must-never-show';

/** Every variable this command reads, cleared before each case so the developer's own shell cannot leak in. */
const ENVIRONMENT = [
  'GOOGLE_MAIL_REFRESH_TOKEN',
  'GOOGLE_REFRESH_TOKEN',
  'GOOGLE_CALENDAR_REFRESH_TOKEN',
  'GOOGLE_CONTACTS_REFRESH_TOKEN',
  'GOOGLE_SERVICE_ACCOUNT_KEY',
  'CONFIG_DIR',
  'SELFHOST_PERSISTENCE',
  'SELFHOST_PGLITE_DIR',
] as const;

const IMAP_SOURCE = {
  type: 'imap-oauth2',
  host: 'imap.example.org',
  port: 993,
  user: 'ana@example.org',
  auth: { kind: 'login', passwordFromEnv: 'SOURCE_PASSWORD' },
};
const GMAIL_SOURCE = { type: 'gmail', user: 'ana@example.org' };
const JMAP_TARGET = {
  type: 'jmap',
  baseUrl: 'https://mail.example.net',
  user: 'ana@example.net',
  auth: { kind: 'basic', passwordFromEnv: 'TARGET_PASSWORD' },
};
const WEBDAV_TARGET = {
  type: 'webdav',
  url: 'https://cloud.example.net/remote.php/dav',
  user: 'ana',
  auth: { kind: 'login', passwordFromEnv: 'TARGET_PASSWORD' },
};

const tempDirs: string[] = [];
afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

/** A config directory holding one mapping file, set as CONFIG_DIR. */
function configWith(mapping: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), 'ownpace-forget-me-cfg-'));
  tempDirs.push(dir);
  writeFileSync(
    join(dir, 'mapping.json'),
    JSON.stringify({ tenantId: TENANT, mappingId: 'm-1', ...mapping }),
  );
  vi.stubEnv('CONFIG_DIR', dir);
  return dir;
}

let out = '';
let err = '';

beforeEach(async () => {
  out = '';
  err = '';
  rowsByQuery.tenants = [];
  storage.acquireError = null;
  storage.tenantQueryError = null;
  theLock.options = {};
  theLock.error = null;
  released.count = 0;
  closed.count = 0;
  queries.length = 0;
  createPgliteDb.mockReset();
  createPgliteDb.mockImplementation(async () => ({ driver: fakeDriver(), close: () => Promise.resolve() }));
  revokeStoredCredentials.mockReset();
  revokeStoredCredentials.mockResolvedValue([]);
  revoke.mockReset();
  revoke.mockImplementation(async ({ kind }: { kind: string }) => ({ kind, status: 'revoked' }));
  for (const name of ENVIRONMENT) vi.stubEnv(name, undefined);
  vi.stubEnv('DATABASE_URL', 'postgres://x/y');
  vi.spyOn(process.stdout, 'write').mockImplementation((c: string | Uint8Array) => {
    out += String(c);
    return true;
  });
  vi.spyOn(process.stderr, 'write').mockImplementation((c: string | Uint8Array) => {
    err += String(c);
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const run = async (argv: string[] = []) => {
  const { forgetMe } = await import('./forget-me.ts');
  return forgetMe(argv);
};

describe('after the data is wiped: the tokens in the environment are still withdrawn', () => {
  // `down -v` takes the database and leaves `.env` and the mapping files. The
  // tokens in `.env` still work at Google, and forget-me can still reach them.
  beforeEach(() => {
    configWith({ source: GMAIL_SOURCE, target: JMAP_TARGET });
    vi.stubEnv('GOOGLE_MAIL_REFRESH_TOKEN', MAIL_TOKEN);
  });

  it('withdraws them when the database holds no organisation, and says why it read nothing else', async () => {
    const code = await run();
    expect(revoke).toHaveBeenCalledWith({ kind: 'gmail', credentials: { refreshToken: MAIL_TOKEN } });
    expect(out).toContain('GOOGLE_MAIL_REFRESH_TOKEN (gmail): revoked\n');
    expect(out).toMatch(/The database holds no organisation/);
    expect(out).toMatch(/WITHOUT THE DATA/);
    expect(code).toBe(2);
  });

  it('never says Done, nor that the data may now be deleted', async () => {
    await run();
    expect(out).not.toMatch(/^Done\./m);
    expect(out).not.toMatch(/You may now delete/);
  });

  it('still allows for it simply being the wrong database', async () => {
    // The other reading of "no data", and cheap to be wrong about.
    await run();
    expect(out).toMatch(/wrong database/i);
    expect(out).toMatch(/BEFORE deleting anything/);
  });

  it('reads no stored credential, and releases the connection it had', async () => {
    await run();
    expect(revokeStoredCredentials).not.toHaveBeenCalled();
    expect(released.count).toBe(1);
    expect(closed.count).toBe(1);
  });

  it('withdraws them when the database cannot be reached: its container went with the wipe', async () => {
    storage.acquireError = Object.assign(new Error('getaddrinfo ENOTFOUND postgres'), { code: 'ENOTFOUND' });
    const code = await run();
    expect(revoke).toHaveBeenCalledWith({ kind: 'gmail', credentials: { refreshToken: MAIL_TOKEN } });
    expect(out).toMatch(/The database could not be reached \(getaddrinfo ENOTFOUND postgres\)/);
    expect(code).toBe(2);
    expect(closed.count).toBe(1);
  });

  it('withdraws them when every address the name resolves to refuses, which Node reports in one error', async () => {
    storage.acquireError = Object.assign(new AggregateError([
      Object.assign(new Error('connect ECONNREFUSED ::1:5432'), { code: 'ECONNREFUSED' }),
      Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), { code: 'ECONNREFUSED' }),
    ]), {});
    const code = await run();
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(code).toBe(2);
  });

  it('refuses, withdrawing nothing, when the database answers and refuses the connection', async () => {
    // A wrong password, or no such database: the data is there, at that
    // address, and nothing a wipe leaves looks like this.
    storage.acquireError = Object.assign(new Error('password authentication failed for user "x"'), { code: '28P01' });
    await expect(run()).rejects.toThrow(/answered, and refused the connection: .*Nothing has been withdrawn/);
    expect(revoke).not.toHaveBeenCalled();
    expect(closed.count).toBe(1);
  });

  it('withdraws them when the database holds none of the appliance’s tables', async () => {
    storage.tenantQueryError = Object.assign(new Error('relation "tenant" does not exist'), { code: '42P01' });
    const code = await run();
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(out).toMatch(/The database holds none of the appliance's tables/);
    expect(code).toBe(2);
    expect(released.count).toBe(1);
  });

  it('withdraws them when DATABASE_URL is not set: after a wipe there is no database to name', async () => {
    vi.stubEnv('DATABASE_URL', undefined);
    const code = await run();
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(out).toMatch(/DATABASE_URL is not set/);
    expect(code).toBe(2);
  });

  it('makes no PGlite database where there is none, and withdraws them all the same', async () => {
    // Opening PGlite on a directory with no database in it makes one there:
    // a wiped appliance would be left holding an empty database it never had.
    const dir = mkdtempSync(join(tmpdir(), 'ownpace-forget-me-pglite-'));
    tempDirs.push(dir);
    vi.stubEnv('SELFHOST_PERSISTENCE', 'pglite');
    vi.stubEnv('SELFHOST_PGLITE_DIR', dir);
    const code = await run();
    expect(createPgliteDb).not.toHaveBeenCalled();
    expect(readdirSync(dir)).toEqual([]);
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(out).toContain(`There is no database in ${dir} (SELFHOST_PGLITE_DIR)`);
    // The next step names the setting a PGlite appliance has, not a server it has not.
    expect(out).toMatch(/this is the wrong directory: set SELFHOST_PGLITE_DIR/);
    expect(out).not.toMatch(/set DATABASE_URL/);
    expect(code).toBe(2);
  });

  it('withdraws them where the data root itself is gone, as after `down -v`: nothing can write there', async () => {
    // The lock is made beside the database: with its directory gone there is nowhere to make it,
    // and nothing that could hold it either. This is the wiped-first case forget-me is for.
    const dir = mkdtempSync(join(tmpdir(), 'ownpace-forget-me-pglite-'));
    tempDirs.push(dir);
    const gone = join(dir, 'gone', 'state', 'pglite');
    vi.stubEnv('SELFHOST_PERSISTENCE', 'pglite');
    vi.stubEnv('SELFHOST_PGLITE_DIR', gone);
    const code = await run();
    expect(createPgliteDb).not.toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(out).toContain(`There is no database in ${gone} (SELFHOST_PGLITE_DIR)`);
    expect(out).not.toMatch(/Nothing has been withdrawn/);
    expect(code).toBe(2);
    expect(existsSync(join(dir, 'gone')), 'nothing made where it was gone').toBe(false);
  });

  it('refuses, withdrawing nothing, when a PGlite database is there and will not open', async () => {
    // Not what a wipe leaves: the data is there, in a form this PGlite cannot
    // read (another version, a damaged or locked directory).
    const dir = mkdtempSync(join(tmpdir(), 'ownpace-forget-me-pglite-'));
    tempDirs.push(dir);
    writeFileSync(join(dir, 'PG_VERSION'), '19\n');
    vi.stubEnv('SELFHOST_PERSISTENCE', 'pglite');
    vi.stubEnv('SELFHOST_PGLITE_DIR', dir);
    createPgliteDb.mockRejectedValue(new Error('database files are incompatible with server'));
    await expect(run()).rejects.toThrow(/could not be opened: database files are incompatible with server\. Nothing has been withdrawn\./);
    expect(revoke).not.toHaveBeenCalled();
  });

  it('opens a PGlite directory that holds a database, as before', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ownpace-forget-me-pglite-'));
    tempDirs.push(dir);
    writeFileSync(join(dir, 'PG_VERSION'), '19\n');
    vi.stubEnv('SELFHOST_PERSISTENCE', 'pglite');
    vi.stubEnv('SELFHOST_PGLITE_DIR', dir);
    rowsByQuery.tenants = [{ id: TENANT, name: 'Acme' }];
    const code = await run();
    expect(createPgliteDb).toHaveBeenCalledWith({ dataDir: dir });
    expect(revokeStoredCredentials).toHaveBeenCalledTimes(1);
    expect(code).toBe(0);
    expect(out).toMatch(/You may now delete the data/);
  });

  it('withdraws what its environment holds beside a PostgreSQL 18 directory it does not read, and says the way on (0181)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ownpace-forget-me-pglite-'));
    tempDirs.push(dir);
    writeFileSync(join(dir, 'PG_VERSION'), '18\n');
    vi.stubEnv('SELFHOST_PERSISTENCE', 'pglite');
    vi.stubEnv('SELFHOST_PGLITE_DIR', dir);
    const code = await run();
    expect(createPgliteDb).not.toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledTimes(1);
    // First what works in the image and the zip alike; the older command is in neither, only in a checkout.
    expect(out).toMatch(/made by PostgreSQL 18, and this release reads PostgreSQL 19\. Start the appliance of this release once, so it carries the database over, stop it, and run forget-me again; or run the forget-me of 0\.2\.0-alpha\.27 or older, which reads it, from a checkout of its tag\./);
    expect(out).toMatch(/NOT DONE\. The appliance's database is still there/);
    expect(out).not.toMatch(/You may now delete|already deleted the data/);
    expect(code).toBe(1);
    expect(existsSync(`${dir}.lock`), 'its lock let go').toBe(false);
  });

  it('withdraws what its environment holds while the database is in the middle of its move, and says to finish the move (0181)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ownpace-forget-me-pglite-'));
    tempDirs.push(dir);
    // A stop between the swap's two renames: the 18 directory kept, the checked one waiting.
    const kept = `${dir}.postgresql-18-20261202T080000Z`;
    mkdirSync(kept);
    writeFileSync(join(kept, 'PG_VERSION'), '18\n');
    tempDirs.push(kept);
    vi.stubEnv('SELFHOST_PERSISTENCE', 'pglite');
    vi.stubEnv('SELFHOST_PGLITE_DIR', dir);
    const code = await run();
    expect(createPgliteDb).not.toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(out).toMatch(/in the middle of its move to PostgreSQL 19.*Start the appliance of this release once, so it finishes the move/s);
    expect(out).toMatch(/NOT DONE/);
    expect(out).not.toContain(`There is no database in ${dir} (SELFHOST_PGLITE_DIR).`);
    expect(code).toBe(1);
  });

  it('refuses while the appliance holds the lock, even where it finds no database, withdrawing nothing (0181)', async () => {
    // At its first start on PostgreSQL 19 the appliance moves its directory away and back: no
    // database there may only mean the move is under way.
    const dir = mkdtempSync(join(tmpdir(), 'ownpace-forget-me-pglite-'));
    tempDirs.push(dir);
    vi.stubEnv('SELFHOST_PERSISTENCE', 'pglite');
    vi.stubEnv('SELFHOST_PGLITE_DIR', dir);
    writeFileSync(`${dir}.lock`, JSON.stringify({ pid: process.ppid, host: hostname(), since: new Date().toISOString(), token: 'the-appliance' }));
    tempDirs.push(`${dir}.lock`);
    await expect(run()).rejects.toThrow(/The database is open in process \d+ on this machine.* Nothing has been withdrawn\./s);
    expect(revoke).not.toHaveBeenCalled();
  });

  it('refuses while the appliance holds its database open, withdrawing nothing (0181)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ownpace-forget-me-pglite-'));
    tempDirs.push(dir);
    writeFileSync(join(dir, 'PG_VERSION'), '19\n');
    vi.stubEnv('SELFHOST_PERSISTENCE', 'pglite');
    vi.stubEnv('SELFHOST_PGLITE_DIR', dir);
    // The appliance's lock, as a running appliance on this machine leaves it: this test's own
    // parent process stands in for it, since it runs.
    writeFileSync(`${dir}.lock`, JSON.stringify({ pid: process.ppid, host: hostname(), since: '2026-12-02T00:00:00.000Z', token: 'the-appliance' }));
    tempDirs.push(`${dir}.lock`);
    await expect(run()).rejects.toThrow(/The database is open in process \d+ on this machine.* Nothing has been withdrawn\./s);
    expect(createPgliteDb).not.toHaveBeenCalled();
    expect(revoke).not.toHaveBeenCalled();
  });

  it('still refuses, withdrawing nothing, over a database error that is not one of those', async () => {
    // Reachable, with its tables, and failing for another reason: not the
    // shape a wipe leaves, so nothing irreversible happens on a guess.
    storage.tenantQueryError = Object.assign(new Error('permission denied for table tenant'), { code: '42501' });
    await expect(run()).rejects.toThrow(/permission denied/);
    expect(revoke).not.toHaveBeenCalled();
  });

  it('lists what only the operator can remove from the mapping files that survived', async () => {
    await run();
    expect(out).toMatch(/Only you can remove these/);
    expect(out).toContain('https://myaccount.google.com/permissions');
    expect(out).toContain('your mail provider’s account or security settings');
    // The mapping's own providers, not every provider there is.
    expect(out).not.toContain('https://www.dropbox.com/account/connected_apps');
  });

  it('never prints a token', async () => {
    await run();
    expect(out + err).not.toContain(MAIL_TOKEN);
    expect(out).not.toContain('undefined');
  });

  it('is NOT DONE when a mapping reads Google and the token is not set where it runs', async () => {
    vi.stubEnv('GOOGLE_MAIL_REFRESH_TOKEN', undefined);
    const code = await run();
    expect(revoke).not.toHaveBeenCalled();
    expect(out).toMatch(/GOOGLE_MAIL_REFRESH_TOKEN \(gmail\): failed — .*not set where forget-me runs/);
    expect(out).toMatch(/NOT DONE/);
    expect(code).toBe(1);
  });

  it('is NOT DONE when Google refuses one', async () => {
    revoke.mockResolvedValue({ kind: 'gmail', status: 'failed', reason: 'Google refused the revocation (HTTP 503).' });
    const code = await run();
    expect(out).toMatch(/GOOGLE_MAIL_REFRESH_TOKEN \(gmail\): failed — Google refused/);
    expect(out).toMatch(/NOT DONE/);
    expect(out).not.toMatch(/You may now delete/);
    expect(code).toBe(1);
  });

  it('withdraws every token set when the mapping files are gone too, and lists every provider', async () => {
    vi.stubEnv('CONFIG_DIR', join(tmpdir(), 'ownpace-forget-me-no-such-dir'));
    vi.stubEnv('GOOGLE_REFRESH_TOKEN', DRIVE_TOKEN);
    const code = await run();
    expect(revoke).toHaveBeenCalledWith({ kind: 'gmail', credentials: { refreshToken: MAIL_TOKEN } });
    expect(revoke).toHaveBeenCalledWith({ kind: 'google_drive', credentials: { refreshToken: DRIVE_TOKEN } });
    expect(out).toMatch(/The mapping files in .* \(CONFIG_DIR\) could not be read/);
    expect(out).toMatch(/every provider/);
    for (const where of [
      'https://myaccount.google.com/permissions',
      'https://entra.microsoft.com',
      'https://www.dropbox.com/account/connected_apps',
      'Devices & sessions',
      'https://account.proton.me',
    ]) {
      expect(out).toContain(where);
    }
    expect(code).toBe(2);
  });

  it('says so when no Google token is set and none is read: there was nothing to withdraw', async () => {
    configWith({ source: IMAP_SOURCE, target: JMAP_TARGET });
    vi.stubEnv('GOOGLE_MAIL_REFRESH_TOKEN', undefined);
    const code = await run();
    expect(revoke).not.toHaveBeenCalled();
    expect(out).toMatch(/No Google refresh token is set in this command's environment/);
    expect(code).toBe(2);
  });

  it('withdraws nothing in a dry run, and ends the same way', async () => {
    const code = await run(['--dry-run']);
    expect(revoke).not.toHaveBeenCalled();
    expect(out).toMatch(/dry run — nothing has been revoked/);
    expect(out).toMatch(/Nothing was revoked/);
    expect(out).toMatch(/WITHOUT THE DATA/);
    expect(code).toBe(2);
  });
});

describe('what it tells an owner to do next, in the words of the page', () => {
  const COMPOSE = 'docker compose -f deploy/selfhost/compose.yml';
  const COMPOSE_PGLITE = `${COMPOSE} -f deploy/selfhost/compose.pglite.yml`;

  /** A PGlite directory with a lock beside it that names this holder, touched just now. */
  function lockedBy(note: Record<string, unknown>): string {
    const dir = mkdtempSync(join(tmpdir(), 'ownpace-forget-me-pglite-'));
    writeFileSync(join(dir, 'PG_VERSION'), '19\n');
    writeFileSync(`${dir}.lock`, JSON.stringify({ since: new Date().toISOString(), token: 'the-appliance', ...note }));
    tempDirs.push(dir, `${dir}.lock`);
    vi.stubEnv('SELFHOST_PERSISTENCE', 'pglite');
    vi.stubEnv('SELFHOST_PGLITE_DIR', dir);
    return dir;
  }

  it('gives the command for the storage, and Windows’ own on Windows', async () => {
    const { ownersCommand } = await import('./forget-me.ts');
    expect(ownersCommand('stop', false, false)).toBe(`${COMPOSE} stop app`);
    expect(ownersCommand('delete', false, false)).toBe(`${COMPOSE} down -v`);
    expect(ownersCommand('stop', true, false)).toBe(`${COMPOSE_PGLITE} stop app`);
    expect(ownersCommand('delete', true, false)).toBe(`${COMPOSE_PGLITE} down -v`);
    expect(ownersCommand('stop', true, true)).toBe('schtasks /End /TN OpenMigrateAppliance');
    expect(ownersCommand('delete', true, true)).toBe('scripts\\uninstall-task.cmd -IncludeData');
  });

  it('the page gives each of them, letter for letter', async () => {
    const { ownersCommand } = await import('./forget-me.ts');
    const page = readFileSync(fileURLToPath(new URL('../../../docs/selfhost-ending-the-service.md', import.meta.url)), 'utf8')
      .replace(/ \\\n +/g, ' ');
    for (const pglite of [false, true]) {
      for (const what of ['stop', 'delete'] as const) expect(page).toContain(`\n${ownersCommand(what, pglite, false)}\n`);
    }
    expect(page).toContain(`\n${ownersCommand('stop', true, true)}\n`);
    expect(page).toContain('-IncludeData');
  });

  it('says who has the database open, and the command that stops it', async () => {
    const { ownersCommand } = await import('./forget-me.ts');
    lockedBy({ pid: process.ppid, host: hostname() });
    const refusal = (await run().catch((e: unknown) => e)) as Error;
    expect(refusal.message).toContain(
      'Nothing has been withdrawn.\nThe appliance has its database open for as long as it runs. Stop it, and ' +
        `run forget-me again:\n  ${ownersCommand('stop', true)}`,
    );
    expect(out, 'refused at once, so nothing said about waiting').toBe('');
  });

  it('says that it waits, once, while it looks whether another container’s appliance still runs', async () => {
    // Under compose the appliance is in another container, whose processes this one cannot see: the
    // lock is watched for over a minute. Until 2026-12-24 that minute passed without a word.
    const dir = lockedBy({ pid: 1, host: 'another-container' });
    let t = Date.now();
    theLock.options = { waitMs: 200, now: () => (t += 10) };
    await expect(run()).rejects.toThrow(/The database is open in process 1 on "another-container".*Stop it, and run forget-me again/s);
    expect(out).toBe(
      `The appliance's lock on its database is there (${dir}.lock). Looking whether the appliance still runs: ` +
        'this takes up to a minute and a half.\n',
    );
    expect(revoke).not.toHaveBeenCalled();
  });

  it('does not say to stop the appliance over a lock it could not make for another reason', async () => {
    lockedBy({ pid: 1, host: 'another-container' });
    theLock.error = Object.assign(new Error('EACCES: permission denied, open'), { code: 'EACCES' });
    const refusal = (await run().catch((e: unknown) => e)) as Error;
    expect(refusal.message).toBe('EACCES: permission denied, open Nothing has been withdrawn.');
  });

  it.each([
    ['PostgreSQL', false],
    ['PGlite', true],
  ])('Done names the command that deletes the data on %s', async (_storage, pglite) => {
    const { ownersCommand } = await import('./forget-me.ts');
    configWith({ source: IMAP_SOURCE, target: JMAP_TARGET });
    if (pglite) rmSync(`${lockedBy({ pid: 1, host: 'x' })}.lock`);
    rowsByQuery.tenants = [{ id: TENANT, name: 'Acme' }];
    expect(await run()).toBe(0);
    expect(out).toContain(`\nDone. You may now delete the data: ${ownersCommand('delete', pglite)}\n`);
  });

  it.each([
    ['PostgreSQL', false],
    ['PGlite', true],
  ])('without the data, on %s, it says that Docker’s settings come with the compose files', async (_storage, pglite) => {
    // `compose.yml` alone, on the appliance that has no database server, starts a new and empty one:
    // it reads as a wiped appliance, and DATABASE_URL is nothing its owner ever set.
    configWith({ source: IMAP_SOURCE, target: JMAP_TARGET });
    if (pglite) {
      const dir = lockedBy({ pid: 1, host: 'x' });
      rmSync(`${dir}.lock`);
      rmSync(join(dir, 'PG_VERSION'));
    }
    expect(await run()).toBe(2);
    expect(out).toMatch(/BEFORE deleting anything\. With Docker that comes from the compose files: name the same -f files as you start the appliance with\.\n$/);
  });

  it('says where compose takes the address from, when the database refuses it', async () => {
    storage.acquireError = Object.assign(new Error('password authentication failed for user "x"'), { code: '28P01' });
    await expect(run()).rejects.toThrow(/With Docker, compose\.yml makes it from the POSTGRES_ lines in deploy\/selfhost\/\.env\.$/);
  });
});

describe('with a tenant to act on', () => {
  beforeEach(() => {
    rowsByQuery.tenants = [{ id: TENANT, name: 'Acme' }];
    configWith({ source: IMAP_SOURCE, target: JMAP_TARGET });
    revokeStoredCredentials.mockResolvedValue([
      { kind: 'nextcloud', status: 'unsupported', reason: 'the provider offers no revocation' },
    ]);
  });

  it('revokes, and reports each outcome with its reason', async () => {
    const code = await run();
    expect(code).toBe(0);
    expect(revokeStoredCredentials).toHaveBeenCalledTimes(1);
    expect(out).toMatch(/nextcloud: unsupported — the provider offers no revocation/);
  });

  it('lists what only the operator can remove', async () => {
    await run();
    expect(out).toMatch(/Only you can remove these/i);
    // On their own machine, before they delete anything: no *we*, and no copy already gone (2026-12-24).
    const listed = out.slice(out.indexOf('Only you can remove these'), out.indexOf('Done.'));
    expect(listed).toContain('Deleting the copy Ownpace keeps does not end it');
    expect(listed).not.toMatch(/\b(?:we|our)\b/i);
  });

  it('says the wipe is safe to do now, and what will survive it', async () => {
    await run();
    expect(out).toMatch(/You may now delete the data/i);
    expect(out).toMatch(/survive that/i);
  });

  it('releases the connection and closes the database', async () => {
    await run();
    expect(released.count).toBe(1);
  });
});

describe('the Google refresh tokens the appliance keeps in its environment', () => {
  beforeEach(() => {
    rowsByQuery.tenants = [{ id: TENANT, name: 'Acme' }];
  });

  it('hands each one to the revoker, with the kind of the source that reads it', async () => {
    // Gmail on the mapping itself, Drive as its files domain: the shape the
    // quickstart builds, and two variables.
    configWith({
      source: GMAIL_SOURCE,
      target: JMAP_TARGET,
      domains: { files: { enabled: true, source: { type: 'google-drive' }, target: WEBDAV_TARGET } },
    });
    vi.stubEnv('GOOGLE_MAIL_REFRESH_TOKEN', MAIL_TOKEN);
    vi.stubEnv('GOOGLE_REFRESH_TOKEN', DRIVE_TOKEN);

    const code = await run();

    expect(revoke).toHaveBeenCalledWith({ kind: 'gmail', credentials: { refreshToken: MAIL_TOKEN } });
    expect(revoke).toHaveBeenCalledWith({ kind: 'google_drive', credentials: { refreshToken: DRIVE_TOKEN } });
    expect(revoke).toHaveBeenCalledTimes(2);
    expect(out).toContain('GOOGLE_MAIL_REFRESH_TOKEN (gmail): revoked\n');
    expect(out).toContain('GOOGLE_REFRESH_TOKEN (google_drive): revoked\n');
    expect(out).toMatch(/revocation: 2 revoked, 0 not supported by the provider, 0 failed/);
    expect(code).toBe(0);
    expect(out).toMatch(/You may now delete the data/);
  });

  it('never prints a token, and never prints a reason that is not there', async () => {
    configWith({ source: GMAIL_SOURCE, target: JMAP_TARGET });
    vi.stubEnv('GOOGLE_MAIL_REFRESH_TOKEN', MAIL_TOKEN);
    await run();
    expect(out + err).not.toContain(MAIL_TOKEN);
    expect(out).not.toContain('undefined');
  });

  it('withdraws one that no mapping reads any more, too: it still works at Google', async () => {
    configWith({ source: IMAP_SOURCE, target: JMAP_TARGET });
    vi.stubEnv('GOOGLE_REFRESH_TOKEN', DRIVE_TOKEN);
    const code = await run();
    expect(revoke).toHaveBeenCalledWith({ kind: 'google_drive', credentials: { refreshToken: DRIVE_TOKEN } });
    expect(code).toBe(0);
    // And the grant behind it is on the list, though no mapping names Google.
    expect(out).toContain('https://myaccount.google.com/permissions');
  });

  it('is NOT DONE when a mapping reads Google and the token is not in this command’s environment', async () => {
    // The run that forgot the appliance's .env. Reporting "nothing stored"
    // here was the old lie: the token is live, in the appliance's environment,
    // and nothing was withdrawn.
    configWith({ source: GMAIL_SOURCE, target: JMAP_TARGET });
    const code = await run();
    expect(revoke).not.toHaveBeenCalled();
    expect(out).toMatch(/GOOGLE_MAIL_REFRESH_TOKEN \(gmail\): failed — .*not set where forget-me runs/);
    expect(code).not.toBe(0);
    expect(out).toMatch(/NOT DONE/);
    expect(out).not.toMatch(/You may now delete/);
  });

  it('is not a failure under domain-wide delegation, which holds no refresh token', async () => {
    configWith({ source: GMAIL_SOURCE, target: JMAP_TARGET });
    vi.stubEnv('GOOGLE_SERVICE_ACCOUNT_KEY', '{"type":"service_account"}');
    const code = await run();
    expect(revoke).not.toHaveBeenCalled();
    expect(out).toMatch(/GOOGLE_MAIL_REFRESH_TOKEN \(gmail\): unsupported — .*domain-wide delegation/);
    expect(code).toBe(0);
  });

  it('expects no token for a domain that is switched off: the appliance never reads it', async () => {
    configWith({
      source: IMAP_SOURCE,
      target: JMAP_TARGET,
      domains: { files: { enabled: false, source: { type: 'google-drive' }, target: WEBDAV_TARGET } },
    });
    const code = await run();
    expect(out).not.toContain('GOOGLE_REFRESH_TOKEN');
    expect(code).toBe(0);
  });

  it('passes the dry run’s revoker, which withdraws nothing, for these too', async () => {
    configWith({ source: GMAIL_SOURCE, target: JMAP_TARGET });
    vi.stubEnv('GOOGLE_MAIL_REFRESH_TOKEN', MAIL_TOKEN);
    const code = await run(['--dry-run']);
    expect(revoke).not.toHaveBeenCalled();
    expect(out).toMatch(/GOOGLE_MAIL_REFRESH_TOKEN \(gmail\): unsupported/);
    expect(out).toMatch(/Nothing was revoked/);
    expect(code).toBe(0);
  });
});

describe('a failure is NOT DONE', () => {
  beforeEach(() => {
    rowsByQuery.tenants = [{ id: TENANT, name: 'Acme' }];
  });

  it('when a stored credential could not be withdrawn: non-zero, and never "You may now delete"', async () => {
    configWith({ source: IMAP_SOURCE, target: JMAP_TARGET });
    revokeStoredCredentials.mockResolvedValue([
      { kind: 'gmail', status: 'failed', reason: 'Could not reach the provider: timeout' },
    ]);
    const code = await run();
    expect(code).not.toBe(0);
    expect(out).toMatch(/NOT DONE/);
    expect(out).toMatch(/Do not delete the data yet/);
    expect(out).not.toMatch(/You may now delete/);
    expect(out).not.toMatch(/^Done\./m);
  });

  it('when Google refuses a token from the environment', async () => {
    configWith({ source: GMAIL_SOURCE, target: JMAP_TARGET });
    vi.stubEnv('GOOGLE_MAIL_REFRESH_TOKEN', MAIL_TOKEN);
    revoke.mockResolvedValue({ kind: 'gmail', status: 'failed', reason: 'Google refused the revocation (HTTP 503).' });
    const code = await run();
    expect(code).not.toBe(0);
    expect(out).toMatch(/GOOGLE_MAIL_REFRESH_TOKEN \(gmail\): failed — Google refused/);
    expect(out).toMatch(/NOT DONE/);
    expect(out).not.toMatch(/You may now delete/);
  });

  it('in a dry run too, when a real run would fail the same way', async () => {
    configWith({ source: GMAIL_SOURCE, target: JMAP_TARGET });
    const code = await run(['--dry-run']);
    expect(code).not.toBe(0);
    expect(out).toMatch(/Nothing was revoked/);
    expect(out).toMatch(/NOT DONE/);
  });
});

describe('what only you can remove comes from the mapping files', () => {
  beforeEach(() => {
    rowsByQuery.tenants = [{ id: TENANT, name: 'Acme' }];
  });

  it('a Google source gets Google’s page, and not only mail-password advice', async () => {
    // The appliance writes its connection rows as `imap` and `jmap` whatever
    // the source is, so a list built from them sent a Gmail migration to
    // look for an app password and never to Google.
    configWith({ source: GMAIL_SOURCE, target: JMAP_TARGET });
    vi.stubEnv('GOOGLE_MAIL_REFRESH_TOKEN', MAIL_TOKEN);
    await run();
    expect(out).toContain('Third-party apps with account access');
    expect(out).toContain('https://myaccount.google.com/permissions');
    // The target's own password is still on it: JMAP's is a mail password.
    expect(out).toContain('your mail provider’s account or security settings');
    // Nothing is read from the connection rows' kinds any more.
    expect(queries.some((q) => q.includes('DISTINCT kind'))).toBe(false);
  });

  it('a password source gets no Google page it never used', async () => {
    configWith({ source: IMAP_SOURCE, target: JMAP_TARGET });
    await run();
    expect(out).not.toContain('myaccount.google.com');
  });

  it('refuses, before withdrawing anything, when the mapping files cannot be read', async () => {
    vi.stubEnv('CONFIG_DIR', join(tmpdir(), 'ownpace-forget-me-no-such-dir'));
    await expect(run()).rejects.toThrow(/CONFIG_DIR/);
    expect(revokeStoredCredentials).not.toHaveBeenCalled();
    expect(revoke).not.toHaveBeenCalled();
  });

  it('refuses when the directory holds no mapping file at all', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ownpace-forget-me-empty-'));
    tempDirs.push(dir);
    vi.stubEnv('CONFIG_DIR', dir);
    await expect(run()).rejects.toThrow(/no mapping file/i);
    expect(revokeStoredCredentials).not.toHaveBeenCalled();
  });
});

describe('run as a script, on either kind of machine', () => {
  // Until alpha.27 the module's URL was matched against the script's path from
  // its first '/', and a Windows path has none: `forget-me` printed nothing
  // there, exited 0, and the guide's next step deletes `secrets.cmd`.
  it('knows itself by a Windows path', async () => {
    const { isTheScript } = await import('./forget-me.ts');
    const url = 'file:///C:/Users/op/Ownpace/apps/selfhost/src/forget-me.ts';
    expect(isTheScript('C:\\Users\\op\\Ownpace\\apps\\selfhost\\src\\forget-me.ts', url, true)).toBe(true);
    expect(isTheScript('c:\\users\\op\\ownpace\\apps\\selfhost\\src\\forget-me.ts', url, true)).toBe(true);
    expect(isTheScript('C:\\Users\\op\\Ownpace\\apps\\selfhost\\src\\index.ts', url, true)).toBe(false);
  });

  it('knows itself by a POSIX path, and not when it is only imported', async () => {
    const { isTheScript } = await import('./forget-me.ts');
    const url = 'file:///srv/ownpace/apps/selfhost/src/forget-me.ts';
    expect(isTheScript('/srv/ownpace/apps/selfhost/src/forget-me.ts', url, false)).toBe(true);
    expect(isTheScript('/srv/ownpace/node_modules/vitest/vitest.mjs', url, false)).toBe(false);
    expect(isTheScript(undefined, url, false)).toBe(false);
  });
});

describe('--dry-run', () => {
  beforeEach(() => {
    rowsByQuery.tenants = [{ id: TENANT, name: 'Acme' }];
    configWith({ source: IMAP_SOURCE, target: JMAP_TARGET });
    revokeStoredCredentials.mockResolvedValue([]);
  });

  it('withdraws nothing and says so', async () => {
    await run(['--dry-run']);
    expect(out).toMatch(/nothing has been revoked/i);
    expect(out).toMatch(/Nothing was revoked/i);
  });

  it('passes a revoker that cannot revoke, rather than trusting a flag downstream', async () => {
    await run(['--dry-run']);
    const revoker = revokeStoredCredentials.mock.calls[0]![2] as { revoke: unknown };
    // NO_REVOCATION, not HttpTokenRevoker: the safety is in what is handed
    // over, not in remembering to check a boolean later.
    expect(revoker).toBeDefined();
    expect(revoker.constructor.name).not.toBe('HttpTokenRevoker');
  });
});
