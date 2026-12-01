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
 */

import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const revokeStoredCredentials = vi.fn();
vi.mock('@openmig/orchestration/revoke-stored-credentials', () => ({
  revokeStoredCredentials: (...args: unknown[]) => revokeStoredCredentials(...args),
}));

const rowsByQuery = { tenants: [] as unknown[] };
const released = { count: 0 };
const queries: string[] = [];

vi.mock('@openmig/ledger', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/ledger')>()),
  createPgDb: () => ({ $pool: {}, close: () => Promise.resolve() }),
  pgDriver: () => ({
    acquire: () =>
      Promise.resolve({
        query: (text: string) => {
          queries.push(text);
          return Promise.resolve({ rows: text.includes('FROM tenant') ? rowsByQuery.tenants : [] });
        },
        release: () => {
          released.count++;
        },
      }),
  }),
  createPgliteDb: () => Promise.resolve({ driver: {}, close: () => Promise.resolve() }),
}));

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
  released.count = 0;
  queries.length = 0;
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

describe('when the data is already gone', () => {
  it('refuses rather than reporting a tidy nothing', async () => {
    const code = await run();
    expect(code).toBe(2);
    expect(out).toBe('');
  });

  it('says the grants are still live — the fact that matters', async () => {
    await run();
    expect(err).toMatch(/still live/i);
    expect(err).toMatch(/not affected/i);
  });

  it('names where to go by hand, per provider', async () => {
    await run();
    for (const provider of ['Google', 'Microsoft', 'Dropbox', 'Nextcloud', 'Proton']) {
      expect(err).toContain(provider);
    }
  });

  it('allows for it simply being the wrong database', async () => {
    // The other reading of "no tenants", and cheap to be wrong about.
    await run();
    expect(err).toMatch(/wrong database/i);
    expect(err).toMatch(/BEFORE deleting anything/);
  });

  it('never revokes anything in that state', async () => {
    vi.stubEnv('GOOGLE_MAIL_REFRESH_TOKEN', MAIL_TOKEN);
    await run();
    expect(revokeStoredCredentials).not.toHaveBeenCalled();
    expect(revoke).not.toHaveBeenCalled();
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
