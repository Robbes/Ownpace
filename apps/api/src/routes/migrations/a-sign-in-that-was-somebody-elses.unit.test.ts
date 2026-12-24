// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SIGN-IN THAT WAS SOMEBODY ELSE'S (2026-12-23; workplan 0108 T8 (e)).
 *
 * A member connects an account with *Connect with Google*, *Microsoft* or
 * *Dropbox*: the page names an address, a window signs in, and the sign-in is
 * saved with that address. Nobody compared the two. Google Drive and Tasks,
 * and everything at Microsoft and Dropbox, read the account that signed in,
 * whatever stands beside it, so somebody preparing a relative's move in a
 * browser of their own could copy their own files into the relative's new
 * account. *Reconnect* could give a running migration another account the same
 * way.
 *
 * Held here, for each provider, through the real routes over a real
 * (in-process) ledger as `app_user`, with only the provider's own answers
 * stood in for:
 *
 *  - the account the page named: handed back, and said to be that one;
 *  - another account: nothing is handed back, and the window and the page both
 *    say which account signed in, which was named, and what to do;
 *  - where it cannot be told, the sign-in is handed back to be checked, with
 *    whose it is as far as anybody said: never refused, and never said to be
 *    the named one;
 *  - *Reconnect* is compared with the saved account's own address, whatever
 *    the panel's box says, and an account saved without one with what the box
 *    says;
 *  - Google is told the named account, to offer it first. Microsoft asks which
 *    account every time and is told none, since it takes one or the other;
 *  - every answer says which press it is for, by the state of the address that
 *    press was given, so a page with two accounts open, saved or new, does not
 *    take one's for the other's. It also says the saved account it was for,
 *    which is what a page left open from before 2026-12-24 goes by;
 *  - the browser's address decides none of it.
 *
 * What this cannot prove: what a real Google, Microsoft or Dropbox answers.
 * Every address is under `.test`, `.org` or `.invalid` examples. UUID family
 * acc0a5ed-…, unused elsewhere in the repo.
 */

process.env.SECRET_ENCRYPTION_KEY ??=
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { log } from '@openmig/shared';

const TENANT = 'acc0a5ed-e29b-41d4-a716-446655440001';
const OTHER_TENANT = 'acc0a5ed-e29b-41d4-a716-446655440002';

/** The relative whose move is prepared, as the page names them. */
const NAMED = 'Anna@example.org';
/** Who the browser is signed in as: the one preparing it. */
const SELF = 'kim@example.org';

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'the-member', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: googleOauthRoutes } = await import('./google-oauth-routes.ts');
const { default: dropboxOauthRoutes } = await import('./dropbox-oauth-routes.ts');
const { default: microsoftOauthRoutes } = await import('./microsoft-oauth-routes.ts');
const { SIGNED_IN_ACCOUNT_SCOPES } = await import('./signed-in-account.ts');
const { MICROSOFT_PERSONAL_TENANT } = await import('./microsoft-signed-in-account.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', googleOauthRoutes);
app.use('/api/migrations', dropboxOauthRoutes);
app.use('/api/migrations', microsoftOauthRoutes);

const ORIGIN = 'https://app.example.test';
const CLIENT = { clientId: 'the-client-id', clientSecret: 'the-client-secret' };
const REFRESH = 'a-sign-in-somebody-gave';
const DRIVE = 'https://www.googleapis.com/auth/drive.readonly';
const DIRECTORY = '11111111-2222-4333-8444-555555555555';

/** A token with these claims, unsigned: it comes straight from the provider's own endpoint. */
const idToken = (claims: Record<string, unknown>) =>
  `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;

/** What the provider answers, by address; a missing one is a call this test did not expect. */
let answers: Record<string, { status: number; body: unknown } | Error> = {};

interface Provider {
  readonly door: 'google' | 'microsoft' | 'dropbox';
  readonly name: string;
  readonly ask: Record<string, unknown>;
  /** The saved kind *Reconnect* is pressed on. */
  readonly kind: string;
  /** Make the provider say this account signed in, or, with null, say nobody did. */
  readonly signsIn: (address: string | null) => void;
}

const TOKEN = {
  google: 'https://oauth2.googleapis.com/token',
  microsoft: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
  dropbox: 'https://api.dropboxapi.com/oauth2/token',
} as const;
const ME = 'https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName,proxyAddresses';
const ACCOUNT = 'https://api.dropboxapi.com/2/users/get_current_account';

const GOOGLE: Provider = {
  door: 'google',
  name: 'Google',
  ask: { sourceType: 'google-drive', ...CLIENT },
  kind: 'google',
  signsIn: (address) => {
    answers = {
      [TOKEN.google]: {
        status: 200,
        body: {
          refresh_token: REFRESH,
          scope: [DRIVE, ...SIGNED_IN_ACCOUNT_SCOPES].join(' '),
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
};

const microsoftToken = (claims: Record<string, unknown> | null) => ({
  status: 200,
  body: {
    refresh_token: REFRESH,
    access_token: 'a-short-lived-token',
    scope: 'Files.Read',
    ...(claims === null ? {} : { id_token: idToken({ aud: CLIENT.clientId, ...claims }) }),
  },
});

const MICROSOFT: Provider = {
  door: 'microsoft',
  name: 'Microsoft',
  ask: { domains: ['file'], ...CLIENT },
  kind: 'microsoft',
  signsIn: (address) => {
    answers = {
      [TOKEN.microsoft]: microsoftToken(
        address === null ? null : { tid: DIRECTORY, iss: `https://login.microsoftonline.com/${DIRECTORY}/v2.0` },
      ),
      [ME]: { status: 200, body: { userPrincipalName: address, mail: address, proxyAddresses: [] } },
    };
  },
};

const DROPBOX: Provider = {
  door: 'dropbox',
  name: 'Dropbox',
  ask: { ...CLIENT },
  kind: 'dropbox',
  signsIn: (address) => {
    answers = {
      [TOKEN.dropbox]: {
        status: 200,
        body: {
          refresh_token: REFRESH,
          access_token: 'a-short-lived-token',
          scope: 'account_info.read files.metadata.read files.content.read',
        },
      },
      [ACCOUNT]:
        address === null
          ? { status: 403, body: {} }
          : { status: 200, body: { account_id: 'dbid:invented', email: address, email_verified: true } },
    };
  },
};

const PROVIDERS: ReadonlyArray<Provider> = [GOOGLE, MICROSOFT, DROPBOX];

/** The saved accounts, as the add door stores them: by kind, with the address it keeps, or none. */
const SAVED = {
  google: ['acc0a5ed-e29b-41d4-a716-446655440011', 'google', { type: 'google', user: NAMED }],
  microsoft: ['acc0a5ed-e29b-41d4-a716-446655440012', 'microsoft', { type: 'microsoft', user: NAMED }],
  dropbox: ['acc0a5ed-e29b-41d4-a716-446655440013', 'dropbox', { type: 'dropbox', user: NAMED }],
} as const;
/** Saved before the address was kept: a Dropbox account and the single Google Drive card. */
const WITHOUT_ADDRESS = {
  google: ['acc0a5ed-e29b-41d4-a716-446655440021', 'google_drive', { type: 'google-drive' }],
  dropbox: ['acc0a5ed-e29b-41d4-a716-446655440023', 'dropbox', { type: 'dropbox' }],
} as const;
/** Saved under a name that is no address, which Microsoft never needed. */
const BY_NAME = 'acc0a5ed-e29b-41d4-a716-446655440031';
/** Another organisation's. */
const NOT_OURS = 'acc0a5ed-e29b-41d4-a716-446655440041';

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  const conn = await driver.acquire();
  try {
    await conn.query('INSERT INTO tenant (id, name) VALUES ($1,$2),($3,$4)', [TENANT, 'ours', OTHER_TENANT, 'not ours']);
    const add = (id: string, tenant: string, kind: string, config: object) =>
      conn.query(
        `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
         VALUES ($1,$2,'source',$3,'an account',$4::jsonb,'connected')`,
        [id, tenant, kind, JSON.stringify(config)],
      );
    for (const [id, kind, config] of [...Object.values(SAVED), ...Object.values(WITHOUT_ADDRESS)]) {
      await add(id, TENANT, kind, config);
    }
    await add(BY_NAME, TENANT, 'microsoft', { type: 'microsoft', user: 'the family' });
    await add(NOT_OURS, OTHER_TENANT, 'google', { type: 'google', user: NAMED });
  } finally {
    await conn.release();
  }
  // PGlite and the migration chain; see awaiting-grant.unit.test.ts for why
  // this is not vitest's default 10s.
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

const WATCHED = ['API_URL', 'WEB_URL', 'MICROSOFT_OAUTH_TENANT'] as const;
const before = Object.fromEntries(WATCHED.map((k) => [k, process.env[k]]));
let warned: string[] = [];
beforeEach(() => {
  process.env.API_URL = ORIGIN;
  process.env.WEB_URL = ORIGIN;
  delete process.env.MICROSOFT_OAUTH_TENANT;
  answers = {};
  warned = [];
  vi.spyOn(log, 'warn').mockImplementation((...args: unknown[]) => void warned.push(args.map(String).join(' ')));
  vi.stubGlobal('fetch', async (url: string) => {
    const answer = answers[String(url)];
    if (answer === undefined) throw new Error(`unexpected fetch: ${String(url)}`);
    if (answer instanceof Error) throw answer;
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const k of WATCHED) {
    if (before[k] === undefined) delete process.env[k];
    else process.env[k] = before[k];
  }
});

const authorize = (p: Provider, body: Record<string, unknown>) =>
  request(app)
    .post(`/api/migrations/${p.door}/authorize`)
    .send({ ...p.ask, ...body });

/** What the window's page did when a browser ran it: what it said, posted and closed. */
interface Ending {
  /** The state of the address the press was given. */
  readonly state?: string;
  readonly status: number;
  readonly says: string;
  readonly posted: ReadonlyArray<{ readonly message: Record<string, unknown>; readonly to: string }>;
  readonly closed: boolean;
}

/**
 * Run the ending's own script, with a page behind the window that opened it,
 * and only where the policy the page came with permits it, as a browser does.
 */
function endingOf(status: number, html: string, policy: string): Ending {
  const posted: Array<{ message: Record<string, unknown>; to: string }> = [];
  let closed = false;
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (script !== undefined && policy.includes(createHash('sha256').update(script, 'utf8').digest('base64'))) {
    runInNewContext(script, {
      window: {
        opener: {
          postMessage: (message: Record<string, unknown>, to: string) =>
            // Out of the script's own context, as a browser clones a message.
            void posted.push(JSON.parse(JSON.stringify({ message, to })) as (typeof posted)[number]),
        },
        close: () => {
          closed = true;
        },
      },
      document: { querySelector: () => ({}) },
    });
  }
  const says = html
    .replace(/<script>[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
  return { status, says, posted, closed };
}

/** Press Connect, sign in as the provider's answer says, and come back. */
async function signIn(p: Provider, body: Record<string, unknown>, extra: Record<string, string> = {}): Promise<Ending> {
  const begun = await authorize(p, body);
  expect(begun.status, JSON.stringify(begun.body)).toBe(200);
  const state = new URL(begun.body.url as string).searchParams.get('state')!;
  const back = await request(app)
    .get(`/api/migrations/${p.door}/callback`)
    .query({ state, code: 'the-code', ...extra });
  return { ...endingOf(back.status, back.text, back.headers['content-security-policy'] ?? ''), state };
}

/** Nothing of the sign-in reached the page: not posted, and not shown to be copied. */
const nothingHandedBack = (ending: Ending): void => {
  expect(JSON.stringify(ending.posted)).not.toContain(REFRESH);
  expect(ending.says).not.toContain(REFRESH);
};

describe.each(PROVIDERS)('Connect with $name, for a new account', (p) => {
  it('hands the sign-in back when the named account is the one that signed in, however it was typed', async () => {
    p.signsIn('anna@example.org');
    const ending = await signIn(p, { account: ` ${NAMED} ` });
    expect(ending.status).toBe(200);
    expect(ending.posted).toEqual([
      {
        to: ORIGIN,
        message: expect.objectContaining({
          type: `ownpace-${p.door}-consent`,
          refreshToken: REFRESH,
          same: true,
          signedInAs: 'anna@example.org',
          named: NAMED,
        }),
      },
    ]);
    // For no saved account: this one is new.
    expect(ending.posted[0]!.message).not.toHaveProperty('connectionId');
    expect(ending.closed).toBe(true);
  });

  it('is not fooled by a character nobody can see, which a pasted address can carry', async () => {
    p.signsIn('anna@example.org');
    // A zero-width space, a word joiner and a direction mark.
    const ending = await signIn(p, { account: 'Anna\u200b@example\u2060.org\u200e' });
    expect(ending.status).toBe(200);
    // And it is saved under the address without them.
    expect(ending.posted[0]!.message).toMatchObject({ same: true, named: NAMED });
  });

  it('hands nothing back when another account signed in, and says which, in the window and to the page', async () => {
    p.signsIn(SELF);
    const ending = await signIn(p, { account: NAMED });
    expect(ending.status).toBe(403);
    nothingHandedBack(ending);

    // The window: who signed in, who was named, and what to do.
    expect(ending.says).toContain(SELF);
    expect(ending.says).toContain(NAMED);
    expect(ending.says).toContain(`Press Connect with ${p.name} again and sign in as ${NAMED}`);
    expect(ending.says).toContain('Nothing was saved');
    // Dropbox cannot be told whom to offer, and would offer the same one again.
    expect(ending.says.includes(`Sign out of ${p.name} in this browser first.`)).toBe(p === DROPBOX);
    // It stays open, so it can be read.
    expect(ending.closed).toBe(false);

    // The page: the same sentence, in both languages, to the page's own address alone.
    expect(ending.posted).toHaveLength(1);
    const { message, to } = ending.posted[0]!;
    expect(to).toBe(ORIGIN);
    expect(message.type).toBe(`ownpace-${p.door}-consent`);
    const refused = message.refused as { message: string; messageNl: string };
    expect(ending.says).toContain(refused.message);
    for (const half of [refused.message, refused.messageNl]) {
      expect(half).toContain(SELF);
      expect(half).toContain(NAMED);
    }
    expect(refused.messageNl).toContain(`Verbinden met ${p.name}`);
    expect(refused.messageNl.includes(`Meld u in deze browser eerst af bij ${p.name}.`)).toBe(p === DROPBOX);
    expect(message).not.toHaveProperty('connectionId');

    // The log says that it happened, and names nobody.
    expect(warned.join('\n')).toMatch(/another account/);
    expect(warned.join('\n')).not.toMatch(/example\.org/);
  });

  it('says it in Dutch in a window begun in Dutch', async () => {
    p.signsIn(SELF);
    const ending = await signIn(p, { account: NAMED, locale: 'nl' });
    const refused = ending.posted[0]!.message.refused as { message: string; messageNl: string };
    expect(ending.says).toContain(refused.messageNl);
    expect(ending.says).toContain('Er is niets opgeslagen');
    expect(ending.says).not.toContain(refused.message);
  });

  it('is not refused when the provider does not say who signed in: handed back, to be checked', async () => {
    p.signsIn(null);
    const ending = await signIn(p, { account: NAMED });
    expect(ending.status).toBe(200);
    expect(ending.posted).toHaveLength(1);
    expect(ending.posted[0]!.message).toMatchObject({
      refreshToken: REFRESH,
      same: false,
      signedInAs: null,
      named: NAMED,
    });
  });

  it('is not refused for a name that is no address: handed back, with whose it is', async () => {
    p.signsIn(SELF);
    const ending = await signIn(p, { account: 'the family' });
    expect(ending.status).toBe(200);
    expect(ending.posted[0]!.message).toMatchObject({ refreshToken: REFRESH, same: false, signedInAs: SELF });
  });

  it('asks for the account before anything is begun', async () => {
    for (const body of [{}, { account: '  ' }]) {
      const res = await authorize(p, body);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('account_required');
      expect(res.body.messageNl).toBeTruthy();
      expect(res.body.url).toBeUndefined();
    }
  });

  it('reads the named account from its own record, never from the address the browser came back to', async () => {
    p.signsIn(SELF);
    const ending = await signIn(p, { account: NAMED }, { account: SELF, named: SELF, login_hint: SELF });
    expect(ending.status).toBe(403);
    nothingHandedBack(ending);
  });
});

describe.each(PROVIDERS)('which press an answer from $name is for', (p) => {
  it.each([
    ['the named account signed in', { account: NAMED }, 'anna@example.org', 'refreshToken'],
    ['nobody can tell who did', { account: 'the family' }, SELF, 'refreshToken'],
    ['another account did', { account: NAMED }, SELF, 'refused'],
    ['a saved account’s own did', { connectionId: SAVED[p.door][0], account: NAMED }, 'anna@example.org', 'refreshToken'],
    ['another one did, for a saved account', { connectionId: SAVED[p.door][0], account: NAMED }, SELF, 'refused'],
  ])('%s: it names the state of the address that press was given', async (_, body, who, carries) => {
    p.signsIn(who);
    const ending = await signIn(p, body);
    expect(ending.posted).toHaveLength(1);
    expect(ending.posted[0]!.message).toHaveProperty(carries);
    expect(ending.state).toMatch(/.{20,}/);
    expect(ending.posted[0]!.message.state).toBe(ending.state);
  });

  it('two presses for two new accounts are told apart', async () => {
    p.signsIn('anna@example.org');
    const [first, second] = [await signIn(p, { account: NAMED }), await signIn(p, { account: NAMED })];
    expect(first.posted[0]!.message.state).not.toBe(second.posted[0]!.message.state);
  });
});

describe.each(PROVIDERS)('Reconnect at $name, on a saved account', (p) => {
  const connectionId = SAVED[p.door][0];

  it('hands the sign-in back when it is the saved account’s', async () => {
    p.signsIn('anna@example.org');
    const ending = await signIn(p, { connectionId, account: NAMED });
    expect(ending.posted[0]!.message).toMatchObject({ refreshToken: REFRESH, same: true, named: NAMED });
  });

  it('says which saved account it was for, for a page left open from before, and so does its refusal', async () => {
    p.signsIn('anna@example.org');
    expect((await signIn(p, { connectionId, account: NAMED })).posted[0]!.message).toMatchObject({ connectionId });
    p.signsIn(SELF);
    const refusal = (await signIn(p, { connectionId, account: NAMED })).posted[0]!.message;
    expect(refusal).toMatchObject({ connectionId });
    expect(refusal).toHaveProperty('refused');
  });

  it('compares with the saved address, whatever name the panel’s box holds', async () => {
    p.signsIn(SELF);
    for (const account of [NAMED, 'the family', '']) {
      const ending = await signIn(p, { connectionId, account });
      expect(ending.status, account).toBe(403);
      nothingHandedBack(ending);
      expect(ending.says).toContain(`this account is ${NAMED}`);
      // What it had is still there, and both ways out are said.
      expect(ending.says).toContain('Nothing was replaced');
      expect(ending.says).toContain(`fill in ${SELF} as the username first`);
      expect(ending.says).toContain('add it as an account of its own');
    }
  });

  it('and with another address typed there, which the account may be put right to (2026-12-24)', async () => {
    // Whether it may is the door's that saves it: `../an-address-put-right.unit.test.ts`.
    p.signsIn(SELF);
    const ending = await signIn(p, { connectionId, account: SELF });
    expect(ending.status).toBe(200);
    expect(ending.posted[0]!.message).toMatchObject({ refreshToken: REFRESH, same: true, named: SELF, connectionId });

    // Somebody else's is refused beside it, by the address that was typed.
    p.signsIn('sam@example.org');
    const another = await signIn(p, { connectionId, account: SELF });
    expect(another.status).toBe(403);
    nothingHandedBack(another);
    expect(another.says).toContain(`the username you filled in is ${SELF}`);
    expect(another.says).not.toContain(NAMED);
  });

  it('finds no account that is another organisation’s, or another provider’s', async () => {
    const elsewhere = PROVIDERS.find((other) => other.door !== p.door)!;
    for (const id of [NOT_OURS, SAVED[elsewhere.door][0], 'acc0a5ed-e29b-41d4-a716-4466554409ff']) {
      const res = await authorize(p, { connectionId: id, account: NAMED });
      expect(res.status, id).toBe(404);
      expect(res.body.error).toBe('connection_not_found');
    }
  });
});

describe.each([GOOGLE, DROPBOX])('Reconnect at $name, on an account saved without its address', (p) => {
  const connectionId = WITHOUT_ADDRESS[p.door as 'google' | 'dropbox'][0];

  it('is not refused for want of one: handed back with whose it is, to be checked', async () => {
    p.signsIn('anna@example.org');
    const ending = await signIn(p, { connectionId, account: NAMED });
    expect(ending.status).toBe(200);
    expect(ending.posted[0]!.message).toMatchObject({
      refreshToken: REFRESH,
      same: false,
      signedInAs: 'anna@example.org',
      named: NAMED,
    });
  });

  it('is refused when it is not the account the panel’s box names', async () => {
    p.signsIn(SELF);
    const ending = await signIn(p, { connectionId, account: NAMED });
    expect(ending.status).toBe(403);
    nothingHandedBack(ending);
    // The box was typed, so it can be corrected.
    expect(ending.says).toContain(`fill that in as the username`);
  });
});

describe('where an account’s name is no address', () => {
  it('Reconnect on an account saved under a name is not refused, and says whose sign-in it is', async () => {
    MICROSOFT.signsIn('anna@example.org');
    const ending = await signIn(MICROSOFT, { connectionId: BY_NAME, account: 'the family' });
    expect(ending.status).toBe(200);
    expect(ending.posted[0]!.message).toMatchObject({ same: false, signedInAs: 'anna@example.org' });
  });

  it('a personal Microsoft account that signs in with a phone number is not called another account', async () => {
    answers = {
      [TOKEN.microsoft]: microsoftToken({
        tid: MICROSOFT_PERSONAL_TENANT,
        iss: `https://login.microsoftonline.com/${MICROSOFT_PERSONAL_TENANT}/v2.0`,
        preferred_username: '+31201234567',
      }),
    };
    const ending = await signIn(MICROSOFT, { account: 'anna@outlook.example' });
    expect(ending.status).toBe(200);
    expect(ending.posted[0]!.message).toMatchObject({ same: false, signedInAs: '+31201234567' });
  });
});

describe('what a provider says of its accounts', () => {
  it('Microsoft: another address of the same mailbox is the same account', async () => {
    MICROSOFT.signsIn('anna.jansen@example.org');
    answers[ME] = {
      status: 200,
      body: {
        userPrincipalName: 'anna.jansen@example.org',
        mail: 'anna.jansen@example.org',
        proxyAddresses: ['SMTP:anna.jansen@example.org', 'smtp:anna@example.org'],
      },
    };
    const ending = await signIn(MICROSOFT, { account: NAMED });
    expect(ending.posted[0]!.message).toMatchObject({ same: true, named: NAMED });
  });

  it('Dropbox: an address it has not verified still says whose account it is', async () => {
    const unverified = (email: string) => {
      DROPBOX.signsIn(email);
      answers[ACCOUNT] = { status: 200, body: { email, email_verified: false } };
    };
    // The one that was named is not turned away for want of a mail nobody opened…
    unverified('anna@example.org');
    expect((await signIn(DROPBOX, { account: NAMED })).posted[0]!.message).toMatchObject({ same: true });
    // …and somebody else's is still somebody else's.
    unverified(SELF);
    const other = await signIn(DROPBOX, { account: NAMED });
    expect(other.status).toBe(403);
    nothingHandedBack(other);
  });

  it.each([
    [MICROSOFT, ME],
    [DROPBOX, ACCOUNT],
  ] as const)('$name: a fault while asking is logged and said as not told, never as another account', async (p, address) => {
    for (const fault of [{ status: 503, body: {} }, new Error('connect ETIMEDOUT')]) {
      p.signsIn(SELF);
      answers[address] = fault;
      warned = [];
      const ending = await signIn(p, { account: NAMED });
      expect(ending.status).toBe(200);
      expect(ending.posted[0]!.message).toMatchObject({ refreshToken: REFRESH, same: false, signedInAs: null });
      expect(warned.join('\n')).toMatch(/who signed in/);
    }
  });
});

describe('what the provider is told of the account that was named', () => {
  const asked = async (p: Provider, body: Record<string, unknown>) =>
    new URL((await authorize(p, body)).body.url as string).searchParams;

  it('Google is told it, to offer that one first, for a new account and for a saved one', async () => {
    expect((await asked(GOOGLE, { account: NAMED })).get('login_hint')).toBe(NAMED);
    expect((await asked(GOOGLE, { connectionId: SAVED.google[0], account: NAMED })).get('login_hint')).toBe(NAMED);
    // Or the one typed to put it right (2026-12-24).
    expect((await asked(GOOGLE, { connectionId: SAVED.google[0], account: SELF })).get('login_hint')).toBe(SELF);
  });

  it('a name that is no address is not offered as one', async () => {
    expect((await asked(GOOGLE, { account: 'the family' })).has('login_hint')).toBe(false);
  });

  it('Microsoft asks which account, whatever was named, and is told none: it does not take the two together', async () => {
    for (const body of [
      { account: NAMED },
      { account: 'the family' },
      { connectionId: SAVED.microsoft[0], account: SELF },
      { connectionId: BY_NAME, account: NAMED },
    ]) {
      const params = await asked(MICROSOFT, body);
      expect(params.get('prompt')).toBe('select_account');
      expect(params.has('login_hint')).toBe(false);
      expect(params.has('domain_hint')).toBe(false);
    }
  });

  it('Google is asked who signed in, beside the data and nothing more', async () => {
    const res = await authorize(GOOGLE, { account: NAMED });
    const scope = new URL(res.body.url as string).searchParams.get('scope');
    expect(scope?.split(' ')).toEqual([DRIVE, ...SIGNED_IN_ACCOUNT_SCOPES]);
    // What the page is told was asked is what was asked.
    expect(res.body.scope).toBe(scope);
  });
});
