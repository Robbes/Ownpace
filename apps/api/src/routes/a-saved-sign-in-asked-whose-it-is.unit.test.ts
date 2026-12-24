// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SAVED SIGN-IN, ASKED WHOSE IT IS (2026-12-23; workplan 0108 T8 (e)).
 *
 * The window of *Connect with …* compares the account that signed in with the
 * one the page named (`migrations/a-sign-in-that-was-somebody-elses.unit.test.ts`).
 * A refresh token reaches the doors that save one without that window too:
 * pasted, or sent by a caller of the API. Those doors saved it under whatever
 * address stood beside it. And two kinds kept no address to compare with: a
 * Dropbox account and the single Google Drive card were asked for one, and
 * dropped it.
 *
 * Held here, through the real connection doors over a real (in-process)
 * ledger as `app_user`, with the probe, the measuring and the provider's
 * answers stood in for:
 *
 *  - adding and replacing refuse another account's sign-in, say whose it is,
 *    and leave everything as it was;
 *  - where nobody can say whose it is, they do what they did before;
 *  - every kind keeps the address it was saved under, and an account saved
 *    without one takes the one typed at its next *Reconnect*, once the provider
 *    has said that this is who signed in;
 *  - an account saved by its address alone, for a link, names the account its
 *    link asks for, whichever provider;
 *  - a *Test* says when the sign-in is not the account's it is saved as, and
 *    whose it is where the account has no address.
 *
 * Every address is under example domains. UUID family acc0a5ee-…, unused
 * elsewhere in the repo.
 */

process.env.SECRET_ENCRYPTION_KEY ??=
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { SecretStore } from '@openmig/core/secret-store';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { log } from '@openmig/shared';

const TENANT = 'acc0a5ee-e29b-41d4-a716-446655440001';
const NAMED = 'anna@example.org';
const SELF = 'kim@example.org';
const OLD = 'the-sign-in-it-had';
const NEW = 'a-sign-in-somebody-pasted';

let driver: LedgerDriver;

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'the-member', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

// The probe answers at once, and nothing is measured: this file is about whose
// sign-in it is, which is asked beside both.
vi.mock('@openmig/orchestration/probe-connection', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/orchestration/probe-connection')>();
  const answer = async () => ({ ok: true, detail: 'stubbed', outcome: { code: 'connectedSession' } });
  return { ...actual, probeSourceConnection: vi.fn(answer), probeTargetConnection: vi.fn(answer) };
});
vi.mock('./qualify-and-remember.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./qualify-and-remember.ts')>();
  return { ...actual, qualifyAndRemember: vi.fn(async () => undefined) };
});

const { resetProbeTestLimit } = await import('../probe-limit.ts');
const { default: connectionRoutes } = await import('./connections.ts');
const { namedAccount } = await import('./migrations/grant-subject.ts');
const { MICROSOFT_PERSONAL_TENANT } = await import('./migrations/microsoft-signed-in-account.ts');

const app = express();
app.use(express.json());
app.use('/api/connections', connectionRoutes);

const CLIENT = { clientId: 'the-client-id', clientSecret: 'the-client-secret' };
const DIRECTORY = '11111111-2222-4333-8444-555555555555';
const idToken = (claims: Record<string, unknown>) =>
  `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;

const TOKEN = {
  google: 'https://oauth2.googleapis.com/token',
  microsoft: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
  dropbox: 'https://api.dropboxapi.com/oauth2/token',
} as const;
const ME = 'https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName,proxyAddresses';
const ACCOUNT = 'https://api.dropboxapi.com/2/users/get_current_account';
const DRIVE = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';

let answers: Record<string, { status: number; body: unknown } | Error> = {};
let asked: Array<{ url: string; body: string; signal: unknown }> = [];

/** The provider says this account holds the sign-in, or, with null, says nothing of it. */
const belongsTo = {
  google: (address: string | null) => {
    answers = {
      [TOKEN.google]: {
        status: 200,
        body: {
          access_token: 'a-short-lived-token',
          scope: 'https://www.googleapis.com/auth/drive.readonly',
          ...(address === null
            ? {}
            : {
                id_token: idToken({
                  iss: 'https://accounts.google.com',
                  aud: CLIENT.clientId,
                  email: address,
                  email_verified: true,
                }),
              }),
        },
      },
    };
  },
  microsoft: (address: string | null) => {
    answers = {
      [TOKEN.microsoft]:
        address === null
          ? { status: 400, body: { error: 'invalid_grant' } }
          : {
              status: 200,
              body: {
                access_token: 'a-short-lived-token',
                id_token: idToken({
                  aud: CLIENT.clientId,
                  tid: DIRECTORY,
                  iss: `https://login.microsoftonline.com/${DIRECTORY}/v2.0`,
                }),
              },
            },
      [ME]: { status: 200, body: { userPrincipalName: address, mail: address, proxyAddresses: [] } },
    };
  },
  dropbox: (address: string | null) => {
    answers = {
      [TOKEN.dropbox]: { status: 200, body: { access_token: 'a-short-lived-token', expires_in: 14400 } },
      [ACCOUNT]:
        address === null ? { status: 403, body: {} } : { status: 200, body: { email: address, email_verified: true } },
    };
  },
} as const;
type Door = keyof typeof belongsTo;

/** Every kind a sign-in is saved on: the card, the kind it is stored as, and its provider. */
const KINDS: ReadonlyArray<readonly [card: string, kind: string, door: Door]> = [
  ['google', 'google', 'google'],
  ['gmail', 'gmail', 'google'],
  ['google-calendar', 'google_calendar', 'google'],
  ['google-contacts', 'google_contacts', 'google'],
  ['google-drive', 'google_drive', 'google'],
  ['microsoft', 'microsoft', 'microsoft'],
  ['dropbox', 'dropbox', 'dropbox'],
];

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}
const sealed = (creds: Record<string, string>) => JSON.stringify(SecretStore.encryptCredentials(creds).encrypted);

interface Row {
  readonly id: string;
  readonly config: Record<string, unknown>;
  readonly secret_ref: string;
  readonly status: string;
}
const rowOf = async (id: string) => (await sql('SELECT * FROM connection WHERE id = $1', [id]))[0] as unknown as Row;
const signInOn = async (id: string) => SecretStore.decryptCredentials((await rowOf(id)).secret_ref).refreshToken;

/** A saved account, as it stands before a door is pressed. */
async function saved(kind: string, config: Record<string, unknown>): Promise<string> {
  const rows = await sql(
    `INSERT INTO connection (tenant_id, role, kind, display_name, config, status, secret_ref)
     VALUES ($1, 'source', $2, 'a saved account', $3::jsonb, 'connected', $4) RETURNING id`,
    [TENANT, kind, JSON.stringify(config), sealed({ ...CLIENT, refreshToken: OLD })],
  );
  return rows[0]!.id as string;
}

const add = (type: string, values: Record<string, string>) =>
  request(app).post('/api/connections').send({ role: 'source', type, displayName: 'an account', values });
const replace = (id: string, values: Record<string, string>) =>
  request(app).put(`/api/connections/${id}/credentials`).send({ values });

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1, $2)', [TENANT, 'ours']);
  // PGlite and both migration chains; see awaiting-grant.unit.test.ts for why
  // this is not vitest's default 10s.
}, 120_000);
afterAll(async () => {
  await driver?.end();
});

let warned: string[] = [];
beforeEach(async () => {
  await sql('DELETE FROM connection WHERE tenant_id = $1', [TENANT]);
  await sql('DELETE FROM audit_log WHERE tenant_id = $1', [TENANT]).catch(() => []);
  resetProbeTestLimit();
  answers = {};
  asked = [];
  warned = [];
  vi.spyOn(log, 'warn').mockImplementation((...args: unknown[]) => void warned.push(args.map(String).join(' ')));
  vi.stubGlobal('fetch', async (url: string, init?: { body?: unknown; signal?: unknown }) => {
    asked.push({ url: String(url), body: String(init?.body ?? ''), signal: init?.signal });
    const answer = answers[String(url)];
    if (answer === undefined) throw new Error(`unexpected fetch: ${String(url)}`);
    if (answer instanceof Error) throw answer;
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(KINDS)('a sign-in pasted for a new %s account', (card, _kind, door) => {
  it('is refused when it is another account’s, and nothing is saved', async () => {
    belongsTo[door](SELF);
    const res = await add(card, { username: NAMED, ...CLIENT, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.error).toBe('another_account');
    for (const half of [res.body.message, res.body.messageNl]) {
      expect(half).toContain(SELF);
      expect(half).toContain(NAMED);
    }
    expect(res.body.message).toContain('Nothing was saved');
    expect(JSON.stringify(res.body)).not.toContain(NEW);
    expect(await sql('SELECT id FROM connection')).toEqual([]);
  });

  it('is saved when it is that account’s, and the account keeps its address', async () => {
    belongsTo[door](NAMED);
    const res = await add(card, { username: ` ${NAMED}`, ...CLIENT, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.signIn).toBeUndefined();
    const row = await rowOf(res.body.id as string);
    expect(row.config.user).toBe(NAMED);
    const listed = await request(app).get('/api/connections');
    expect(listed.body.connections[0].knownValues.username).toBe(NAMED);
  });

  it('is not called another account’s for a character nobody can see in the address, and is saved without it', async () => {
    // Saved with it, the provider was asked for an account it does not know:
    // Google's mail, calendars and contacts sign in under this name.
    belongsTo[door](NAMED);
    const res = await add(card, { username: `\u202a${NAMED}\u202c`, ...CLIENT, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.signIn).toBeUndefined();
    expect((await rowOf(res.body.id as string)).config.user).toBe(NAMED);
  });
});

describe.each(['google', 'microsoft', 'dropbox'] as const)('when %s cannot say whose it is', (door) => {
  const card = door === 'google' ? 'google-drive' : door;
  it.each([
    ['it does not say', () => belongsTo[door](null)],
    [
      'it is out of order',
      () => {
        answers = { [TOKEN[door]]: { status: 503, body: { error: 'temporarily_unavailable' } } };
      },
    ],
    [
      'it cannot be reached',
      () => {
        answers = { [TOKEN[door]]: new Error('connect ETIMEDOUT') };
      },
    ],
  ] as const)('the account is saved as before: %s', async (_when, given) => {
    given();
    const res = await add(card, { username: NAMED, ...CLIENT, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.signIn).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toMatch(/ETIMEDOUT|temporarily_unavailable/);
  });
});

describe('a new account named by something that is no address', () => {
  it.each([
    ['google-drive', 'google'],
    ['dropbox', 'dropbox'],
  ] as const)('%s: is saved, says whose sign-in it holds, and keeps no such name', async (card, door) => {
    belongsTo[door](SELF);
    const res = await add(card, { username: 'the family', ...CLIENT, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.signIn).toEqual({ signedInAs: SELF });
    expect((await rowOf(res.body.id as string)).config).toEqual({ type: card });
  });
});

describe('what is not a sign-in is not asked about', () => {
  it('an account saved by its address alone, for a link, asks nobody, and its link has an account to name', async () => {
    for (const [card, kind] of KINDS) {
      const res = await add(card, { username: NAMED });
      expect(res.status, card).toBe(201);
      const row = await rowOf(res.body.id as string);
      // Read as a grant link reads it: until 2026-12-23 a Dropbox account and
      // the Google Drive card named nobody here, so no link could be made.
      expect(
        namedAccount({ source: { id: row.id, kind, config: row.config, secretRef: row.secret_ref }, sourceOverride: null } as never),
        card,
      ).toBe(NAMED);
    }
    expect(asked).toEqual([]);
  });

  it('nor carries its address a character nobody can see, which its link would hand the provider', async () => {
    for (const [card, kind] of KINDS) {
      const res = await add(card, { username: `Anna@exam\u200bple.org\u200e` });
      expect(res.status, card).toBe(201);
      expect((await rowOf(res.body.id as string)).config.user, card).toBe('Anna@example.org');

      // One saved with it before this was so is asked for as it reads.
      const before = { source: { id: 'x', kind, config: { user: `Anna@exam\u200bple.org` }, secretRef: null }, sourceOverride: null };
      expect(namedAccount(before as never), card).toBe('Anna@example.org');
    }
    // And nothing but such characters is no address at all.
    const none = await add('google', { username: '\u200b' });
    expect(none.status).toBe(400);
    expect(none.body).toMatchObject({ error: 'missing_fields', fields: ['username'] });
  });

  it('nor is a service account’s key, or Gmail’s app password, whatever stands beside it', async () => {
    await add('google-drive', { username: NAMED, serviceAccountKey: '{"client_email":"x"}', refreshToken: NEW, ...CLIENT });
    await add('gmail', { username: NAMED, appPassword: 'abcd efgh ijkl mnop', refreshToken: NEW, ...CLIENT });
    expect(asked).toEqual([]);
  });

  it('nor is a mailbox with a password', async () => {
    const res = await request(app)
      .post('/api/connections')
      .send({
        role: 'source',
        type: 'imap',
        displayName: 'a mailbox',
        values: { host: 'imap.example.org', port: '993', username: SELF, password: 'x' },
      });
    expect(res.status).toBe(201);
    expect(asked).toEqual([]);
  });

  it('and a login that is no address is saved as it reads too, on both sides, its password as it came', async () => {
    // A server refuses a name with such a character in it as a wrong
    // password, and the page shows nothing to correct.
    const password = '\u200bas typed ';
    for (const [role, type, host] of [
      ['source', 'imap', 'imap.example.org'],
      ['target', 'imap', 'imap.example.org'],
      ['target', 'caldav', 'dav.example.org'],
    ] as const) {
      const res = await request(app)
        .post('/api/connections')
        .send({ role, type, displayName: 'a server', values: { host, port: '993', username: '\u200bAB12345\u2060', password } });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      const row = await rowOf(res.body.id as string);
      expect(SecretStore.decryptCredentials(row.secret_ref), `${role} ${type}`).toMatchObject({ username: 'AB12345', password });
      expect(JSON.stringify(row.config), `${role} ${type}`).not.toMatch(/\u200b|\u2060/);
    }
  });

  it('so are a mailbox’s own login beside it, and a destination’s when its password is replaced', async () => {
    const values = {
      host: 'sync.infomaniak.com',
      port: '443',
      username: 'AB12345\u200e',
      password: 'one',
      mailUsername: `\u202a${NAMED}\u202c`,
      mailPassword: 'two\u200b',
    };
    const stored = { username: 'AB12345', password: 'one', mailUsername: NAMED, mailPassword: 'two\u200b' };
    const res = await request(app)
      .post('/api/connections')
      .send({ role: 'target', type: 'infomaniak', displayName: 'a destination', values });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const id = res.body.id as string;
    expect(SecretStore.decryptCredentials((await rowOf(id)).secret_ref)).toMatchObject(stored);

    const next = await replace(id, { ...values, password: 'three' });
    expect(next.status, JSON.stringify(next.body)).toBe(200);
    expect(SecretStore.decryptCredentials((await rowOf(id)).secret_ref)).toMatchObject({ ...stored, password: 'three' });
  });
});

describe.each(KINDS)('replacing the sign-in of a saved %s account', (card, kind, door) => {
  const config = { type: card, user: NAMED };

  it('is refused when the new one is another account’s: the one it had stays', async () => {
    const id = await saved(kind, config);
    belongsTo[door](SELF);
    // With the account's own address in the box. Another one typed there is
    // compared itself: `an-address-put-right.unit.test.ts`.
    const res = await replace(id, { username: NAMED, ...CLIENT, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.error).toBe('another_account');
    expect(res.body.message).toContain(`this account is ${NAMED}`);
    expect(res.body.message).toContain('Nothing was replaced');
    // Two ways out: the address it is saved as was wrong, or it is another account.
    expect(res.body.message).toContain(`fill in ${SELF} as the username first`);
    expect(res.body.message).toContain('add it as an account of its own');
    expect(res.body.messageNl).toContain(`Vul dan eerst ${SELF} in als gebruikersnaam`);
    expect(await signInOn(id)).toBe(OLD);
    // Somebody tried, and that is recorded as every refused replacement is.
    const audit = await sql(`SELECT action, detail FROM audit_log WHERE action = 'connection.credentials_replaced'`);
    expect(audit).toHaveLength(1);
    expect(audit[0]!.detail).toMatchObject({ connectionId: id, accountStored: false });
    expect(JSON.stringify(audit)).not.toMatch(/example\.org/);
  });

  it('is stored when it is the saved account’s', async () => {
    const id = await saved(kind, config);
    belongsTo[door]('Anna@Example.org');
    const res = await replace(id, { username: NAMED, ...CLIENT, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.rotated).toBe(true);
    expect(await signInOn(id)).toBe(NEW);
    expect((await rowOf(id)).config).toEqual(config);
  });
});

describe.each([
  ['google-drive', 'google_drive', 'google', { type: 'google-drive', rootFolderId: 'a-folder' }],
  ['dropbox', 'dropbox', 'dropbox', { type: 'dropbox', rootPath: '/Family' }],
] as const)('replacing the sign-in of a %s account saved without its address', (_card, kind, door, config) => {
  it('is not refused for want of one, says whose it is, and keeps the address typed from then on', async () => {
    const id = await saved(kind, config);
    belongsTo[door](NAMED);
    const res = await replace(id, { username: NAMED, ...CLIENT, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.signIn).toEqual({ signedInAs: NAMED });
    expect(await signInOn(id)).toBe(NEW);
    // Where it reads from is as it was; only the address is new.
    expect((await rowOf(id)).config).toEqual({ ...config, user: NAMED });

    // So the next one is compared.
    belongsTo[door](SELF);
    const next = await replace(id, { username: NAMED, ...CLIENT, refreshToken: 'another-one' });
    expect(next.status).toBe(409);
    expect(await signInOn(id)).toBe(NEW);
  });

  it('keeps it without a character nobody can see', async () => {
    const id = await saved(kind, config);
    belongsTo[door](NAMED);
    const res = await replace(id, { username: `\u202a${NAMED}\u202c`, ...CLIENT, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect((await rowOf(id)).config).toEqual({ ...config, user: NAMED });
  });

  it('is refused when it is not the account that was typed, and keeps no address', async () => {
    const id = await saved(kind, config);
    belongsTo[door](SELF);
    const res = await replace(id, { username: NAMED, ...CLIENT, refreshToken: NEW });
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('fill that in as the username');
    expect(await signInOn(id)).toBe(OLD);
    expect((await rowOf(id)).config).toEqual(config);
  });

  it.each([
    ['the provider does not say who signed in', null],
    ['it says a phone number', '+31201234567'],
  ])('is not refused when %s, and keeps no address nobody compared', async (_when, says) => {
    // A mistyped one would turn the account’s own owner away from then on.
    const id = await saved(kind, config);
    belongsTo[door](says);
    const res = await replace(id, { username: 'ana@example.org', ...CLIENT, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(await signInOn(id)).toBe(NEW);
    expect((await rowOf(id)).config).toEqual(config);
  });

  it('keeps no name that is no address', async () => {
    const id = await saved(kind, config);
    belongsTo[door](NAMED);
    const res = await replace(id, { username: 'the family', ...CLIENT, refreshToken: NEW });
    expect(res.status).toBe(200);
    expect(res.body.signIn).toEqual({ signedInAs: NAMED });
    expect((await rowOf(id)).config).toEqual(config);
  });
});

describe('a Test says whose sign-in a saved account holds, where that is news', () => {
  const test = (id: string) => request(app).post(`/api/connections/${id}/test`).send({});

  it.each(KINDS)('%s: when it is not the account’s it is saved as, and it goes on working', async (card, kind, door) => {
    const id = await saved(kind, { type: card, user: NAMED });
    belongsTo[door](SELF);
    const res = await test(id);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.signIn).toEqual({ signedInAs: SELF, named: NAMED });
    // It keeps what it has: said, not taken away.
    expect(await signInOn(id)).toBe(OLD);
    expect((await rowOf(id)).status).toBe('connected');
  });

  it.each([
    ['google', 'google'],
    ['google-drive', 'google_drive'],
  ] as const)('%s: a sign-in Google names nobody for is asked at Drive, which is what it reads', async (card, kind) => {
    // Every Google sign-in from before 2026-12-23: it was not asked who it is.
    const id = await saved(kind, { type: card, user: NAMED });
    belongsTo.google(null);
    answers[DRIVE] = { status: 200, body: { user: { emailAddress: SELF } } };
    expect((await test(id)).body.signIn).toEqual({ signedInAs: SELF, named: NAMED });
    answers[DRIVE] = { status: 200, body: { user: { emailAddress: NAMED } } };
    expect((await test(id)).body).not.toHaveProperty('signIn');
    answers[DRIVE] = { status: 403, body: { error: {} } };
    expect((await test(id)).body).not.toHaveProperty('signIn');
  });

  it('a Google sign-in that may not read Drive is not asked there', async () => {
    const id = await saved('google', { type: 'google', user: NAMED });
    answers = {
      [TOKEN.google]: {
        status: 200,
        body: { access_token: 'a-short-lived-token', scope: 'https://www.googleapis.com/auth/tasks.readonly' },
      },
    };
    expect((await test(id)).body).not.toHaveProperty('signIn');
    expect(asked.map((a) => a.url)).toEqual([TOKEN.google]);
    expect(warned).toEqual([]);
  });

  it('when the account has no address of its own', async () => {
    const id = await saved('dropbox', { type: 'dropbox' });
    belongsTo.dropbox(SELF);
    expect((await test(id)).body.signIn).toEqual({ signedInAs: SELF });
  });

  it('and says nothing when it is the account’s, or when nobody says', async () => {
    const id = await saved('microsoft', { type: 'microsoft', user: NAMED });
    belongsTo.microsoft(NAMED);
    expect((await test(id)).body).not.toHaveProperty('signIn');
    belongsTo.microsoft(null);
    expect((await test(id)).body).not.toHaveProperty('signIn');
  });
});

describe('how each provider is asked', () => {
  it.each(['google', 'microsoft', 'dropbox'] as const)('%s: every request has an end', async (door) => {
    belongsTo[door](NAMED);
    await add(door, { username: NAMED, ...CLIENT, refreshToken: NEW });
    expect(asked.length).toBeGreaterThan(0);
    for (const a of asked) expect(a.signal, a.url).toBeInstanceOf(AbortSignal);
  });

  it('Microsoft: for who signed in alone, at the directory the sign-in belongs to', async () => {
    const tenant = 'contoso.onmicrosoft.com';
    belongsTo.microsoft(NAMED);
    answers[`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`] = answers[TOKEN.microsoft]!;
    const res = await add('microsoft', { username: NAMED, ...CLIENT, tenantId: tenant, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const exchange = new URLSearchParams(asked.find((a) => a.url.includes(tenant))!.body);
    expect(exchange.get('grant_type')).toBe('refresh_token');
    expect(exchange.get('scope')).toBe('openid email profile User.Read');
  });

  it('Microsoft: a personal account by its own sign-in name, without asking a directory it is not in', async () => {
    answers = {
      [TOKEN.microsoft]: {
        status: 200,
        body: {
          access_token: 'a-short-lived-token',
          id_token: idToken({
            aud: CLIENT.clientId,
            tid: MICROSOFT_PERSONAL_TENANT,
            iss: `https://login.microsoftonline.com/${MICROSOFT_PERSONAL_TENANT}/v2.0`,
            preferred_username: 'anna@outlook.example',
          }),
        },
      },
    };
    const res = await add('microsoft', { username: NAMED, ...CLIENT, refreshToken: NEW });
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('anna@outlook.example');
    expect(asked.some((a) => a.url === ME)).toBe(false);
  });

  it('with the deployment’s own application, where the account carries none', async () => {
    process.env.DROPBOX_OAUTH_CLIENT_ID = 'the-deployments-key';
    process.env.DROPBOX_OAUTH_CLIENT_SECRET = 'the-deployments-secret';
    try {
      belongsTo.dropbox(SELF);
      expect((await add('dropbox', { username: NAMED, refreshToken: NEW })).status).toBe(409);
      expect(asked[0]!.body).toContain('client_id=the-deployments-key');
    } finally {
      delete process.env.DROPBOX_OAUTH_CLIENT_ID;
      delete process.env.DROPBOX_OAUTH_CLIENT_SECRET;
    }
  });
});
