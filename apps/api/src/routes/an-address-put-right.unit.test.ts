// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SAVED ACCOUNT'S ADDRESS, PUT RIGHT (2026-12-24; workplan 0108 T8 (e)).
 *
 * *Reconnect* compares the account that signs in with the address the account
 * is saved under, and no screen changed that address: one saved with a typing
 * mistake, or under another address of the same person's, was turned away at
 * every *Reconnect*. Where a kind keeps its login in the credentials alone, the
 * opposite: another login typed beside a new password moved every migration on
 * the account to it, and nobody asked.
 *
 * Held here, through the real door over a real (in-process) ledger as
 * `app_user`, with the probe, the measuring and the providers stood in for:
 *
 *  - while nothing was copied, another address is taken, for every kind on
 *    both sides, and every copy of it follows in one transaction;
 *  - once something was, it is taken only where the provider says that both are
 *    one account, and refused in words everywhere else: nothing is changed;
 *  - a pass that runs is waited for, and one that begins, or copies its first
 *    item, while the new sign-in is tested, is seen before anything is stored;
 *  - a Microsoft 365 account's tenant goes by the same rule, and one stored in
 *    a form that is refused now ends when the right one is typed;
 *  - an account saved without an address is judged by the sign-in it has;
 *  - of two logins, as Infomaniak has, and of two names, as an earlier
 *    replacement could leave, each is judged by what goes by it;
 *  - a plain *Reconnect* that was being tested when the address changed does
 *    not sign the account in as the old one again;
 *  - while a migration on the account starts over, another address is refused
 *    and the order stands (workplan 0190). And what a start over took out may
 *    come again uncounted under another address of the same account, and not
 *    from or to another one;
 *  - the doors that guard *Reconnect* guard this, and the record says that an
 *    address changed and never which;
 *  - the list says what an account is saved as, and nothing secret with it.
 *
 * Every address is under example domains. UUID family add7e55e-…, unused
 * elsewhere in the repo.
 */

process.env.SECRET_ENCRYPTION_KEY ??=
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { SecretStore } from '@openmig/core/secret-store';
import { pgliteDriver, runMigrations, startOverOf, withTenant, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import {
  bytesToCopyAgain, confirmStartOver, log, noteStartOverCounted, noteStartOverRemoved, noteStartedOver, orderStartOver, readStartOver, startOverOrdered, stopStartOver,
  type DiscoveryDomain, type StartOverOf,
} from '@openmig/shared';

const TENANT = 'add7e55e-e29b-41d4-a716-446655440001';
const PERSON = 'add7e55e-e29b-41d4-a716-446655440002';
/** What the account is saved as, and what somebody types instead. */
const SAVED = 'ana@example.org';
const TYPED = 'anna@example.org';
const SOMEBODY = 'kim@example.org';
/** The sign-in the account has, and the one that comes with the new address. */
const OLD = 'the-sign-in-it-had';
const NEW = 'the-new-sign-in';

let driver: LedgerDriver;
const counted: string[] = [];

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

/** What the test of the new sign-in was asked with, and what happens while it runs. */
const probed: Array<{ kind: string; config: Record<string, unknown>; creds: Record<string, string> }> = [];
let meanwhile: () => Promise<void> = async () => {};
vi.mock('@openmig/orchestration/probe-connection', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/orchestration/probe-connection')>();
  const answer = async (kind: string, config: Record<string, unknown>, creds: Record<string, string>) => {
    probed.push({ kind, config, creds });
    await meanwhile();
    return { ok: true, detail: 'stubbed', outcome: { code: 'connectedSession' } };
  };
  return { ...actual, probeSourceConnection: vi.fn(answer), probeTargetConnection: vi.fn(answer) };
});
const measured: Array<Record<string, unknown>> = [];
vi.mock('./qualify-and-remember.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./qualify-and-remember.ts')>();
  return {
    ...actual,
    qualifyAndRemember: vi.fn(async (_t: string, _id: string, _kind: string, config: Record<string, unknown>) => {
      measured.push(config);
      return undefined;
    }),
  };
});
// The count that follows is asked of the queue, which this file has none of.
vi.mock('./migrations/copy-everything.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./migrations/copy-everything.ts')>();
  return {
    ...actual,
    countEverythingAgain: vi.fn(async (_source: unknown, { mappingId }: { mappingId: string }) => void counted.push(mappingId)),
  };
});

const { resetProbeTestLimit } = await import('../probe-limit.ts');
const { default: connectionRoutes } = await import('./connections.ts');

const app = express();
app.use(express.json());
app.use('/api/connections', connectionRoutes);

const CLIENT = { clientId: 'the-client-id', clientSecret: 'the-client-secret' };
const idToken = (claims: Record<string, unknown>) =>
  `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;

/** Whose each sign-in is, as its provider says it; a sign-in not listed no longer works. */
let signIns: Record<string, { address: string; also?: string[]; tid?: string }> = {};

/** The three providers, each asked as the door asks it. */
const providers = async (url: string, init?: { body?: unknown; headers?: unknown }): Promise<Response> => {
  const says = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const { hostname, pathname } = new URL(url);
  const sent = new URLSearchParams(String(init?.body ?? ''));
  const token = sent.get('refresh_token');
  const whose = signIns[token ?? ''];
  const bearer = String((init?.headers as Record<string, string> | undefined)?.Authorization ?? '').replace('Bearer for ', '');
  const holder = signIns[bearer];
  if (hostname === 'oauth2.googleapis.com' || hostname === 'api.dropboxapi.com' || hostname === 'login.microsoftonline.com') {
    if (!pathname.includes('/2/users/')) {
      if (!whose) return says({ error: 'invalid_grant' }, 400);
      const claims =
        hostname === 'oauth2.googleapis.com'
          ? { iss: 'https://accounts.google.com', aud: CLIENT.clientId, email: whose.address, email_verified: true }
          : ((tid = whose.tid ?? DIRECTORY) => ({
              aud: sent.get('client_id'),
              tid,
              iss: `https://login.microsoftonline.com/${tid}/v2.0`,
              preferred_username: whose.address,
            }))();
      return says({ access_token: `for ${token}`, id_token: idToken(claims) });
    }
    return holder ? says({ email: holder.address, email_verified: true }) : says({}, 401);
  }
  if (hostname === 'graph.microsoft.com') {
    return holder
      ? says({ userPrincipalName: holder.address, mail: holder.also?.[0] ?? holder.address, proxyAddresses: (holder.also ?? []).map((a) => `smtp:${a}`) })
      : says({}, 401);
  }
  throw new Error(`unexpected fetch: ${url}`);
};
const DIRECTORY = '11111111-2222-4333-8444-555555555555';
/** Microsoft's own, for every personal account. */
const PERSONAL = '9188040d-6c67-4c5b-b112-36a304b66dad';

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}
const one = async (text: string, params: unknown[] = []) => (await sql(text, params))[0]!;
const idOf = async (text: string, params: unknown[] = []) => (await one(text, params)).id as string;
const sealed = (creds: Record<string, string>) => JSON.stringify(SecretStore.encryptCredentials(creds).encrypted);

interface Kept {
  readonly display_name: string;
  readonly config: Record<string, unknown>;
  readonly secret_ref: string;
  readonly status: string;
}
const kept = async (id: string) => (await one('SELECT * FROM connection WHERE id = $1', [id])) as unknown as Kept;
const credsOf = async (id: string) => SecretStore.decryptCredentials((await kept(id)).secret_ref);

type Side = 'source' | 'target';

/** A saved account, with the one mailbox row a migration makes for it. */
async function account(
  side: Side,
  kind: string,
  config: Record<string, unknown>,
  creds: Record<string, string>,
  name = 'a saved account',
): Promise<{ id: string; mailbox: string }> {
  const id = await idOf(
    `INSERT INTO connection (tenant_id, role, kind, display_name, config, status, secret_ref)
     VALUES ($1, $2, $3, $4, $5::jsonb, 'connected', $6) RETURNING id`,
    [TENANT, side, kind, name, JSON.stringify(config), sealed(creds)],
  );
  const mailbox = await idOf(
    `INSERT INTO mailbox (tenant_id, connection_id, kind, external_id, primary_address)
     VALUES ($1, $2, 'user', 'primary', $3) RETURNING id`,
    [TENANT, id, SAVED],
  );
  return { id, mailbox };
}

/** A migration on it: from this account, or into it, with the other side a stranger to these cases. */
async function migration(
  side: Side,
  on: { mailbox: string },
  { override = null, targetOverride = null, status = 'active' }: { override?: unknown; targetOverride?: unknown; status?: string } = {},
): Promise<string> {
  const other = await account(side === 'source' ? 'target' : 'source', 'imap', { type: 'imap', user: 'other@example.org' }, { username: 'other@example.org', password: 'x' });
  const [from, to] = side === 'source' ? [on.mailbox, other.mailbox] : [other.mailbox, on.mailbox];
  return idOf(
    `INSERT INTO mailbox_mapping (tenant_id, source_mailbox_id, target_mailbox_id, status, name, source_config_override, target_config_override)
     VALUES ($1, $2, $3, $4, 'the migration', $5::jsonb, $6::jsonb) RETURNING id`,
    [TENANT, from, to, status, override === null ? null : JSON.stringify(override), targetOverride === null ? null : JSON.stringify(targetOverride)],
  );
}
let items = 0;
const copied = (mappingId: string, domain = 'email') =>
  sql(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
     VALUES ($1, $2, $3, 'INBOX', $4, $4, 'copied')`,
    [TENANT, mappingId, domain, `item-${++items}`],
  );
const aPass = (mappingId: string, status = 'running') =>
  sql(`INSERT INTO run (tenant_id, mapping_id, kind, status, started_at) VALUES ($1, $2, 'incremental', $3, now())`, [TENANT, mappingId, status]);
const mappingRow = (id: string) => one('SELECT * FROM mailbox_mapping WHERE id = $1', [id]);
const recorded = () => sql(`SELECT detail FROM audit_log WHERE action = 'connection.credentials_replaced' ORDER BY at`);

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

beforeEach(async () => {
  await sql('DELETE FROM connection WHERE tenant_id = $1', [TENANT]);
  await sql('DELETE FROM person WHERE tenant_id = $1', [TENANT]);
  await sql('DELETE FROM organisation_hold WHERE tenant_id = $1', [TENANT]);
  await sql(`UPDATE tenant SET status = 'active' WHERE id = $1`, [TENANT]);
  await sql('TRUNCATE audit_log');
  resetProbeTestLimit();
  signIns = {};
  probed.length = 0;
  measured.length = 0;
  counted.length = 0;
  meanwhile = async () => {};
  vi.spyOn(log, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', providers);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/**
 * Every kind that has an address or a login, as each door stores it: where the
 * name is in the settings, where in the credentials, and the boxes its panel sends.
 */
interface Kind {
  readonly side: Side;
  readonly kind: string;
  readonly config: (name: string) => Record<string, unknown>;
  readonly creds: (name: string) => Record<string, string>;
  readonly values: (name: string) => Record<string, string>;
  /** The keys a migration's own override keeps it under. */
  readonly override?: 'user' | 'mailbox' | 'userId';
}
const signIn = (kind: string, type: string): Kind => ({
  side: 'source',
  kind,
  config: (user) => ({ type, user }),
  creds: () => ({ ...CLIENT, refreshToken: OLD }),
  values: (username) => ({ username, ...CLIENT, refreshToken: NEW }),
  override: 'user',
});
const login = (side: Side, kind: string, config: Kind['config'], more: Record<string, string> = {}): Kind => ({
  side,
  kind,
  config,
  creds: (username) => ({ username, password: OLD }),
  values: (username) => ({ host: 'server.example.org', port: '443', ...more, username, password: NEW }),
  override: 'user',
});
const KEY = '{"client_email":"robot@example.org"}';
const SIGN_INS: ReadonlyArray<Kind> = [
  signIn('google', 'google'),
  signIn('gmail', 'gmail'),
  signIn('google_calendar', 'google-calendar'),
  signIn('google_contacts', 'google-contacts'),
  signIn('google_drive', 'google-drive'),
  signIn('microsoft', 'microsoft'),
  signIn('dropbox', 'dropbox'),
];
const M365: Kind = {
  side: 'source',
  kind: 'o365',
  config: (mailbox) => ({ type: 'graph-mail', tenantId: 'contoso.example', mailbox }),
  creds: (username) => ({ username, tenantId: 'contoso.example', ...CLIENT }),
  values: (username) => ({ username, tenantId: 'contoso.example', ...CLIENT }),
  override: 'mailbox',
};
const LOGINS: ReadonlyArray<Kind> = [
  login('source', 'imap', (user) => ({ type: 'imap', host: 'server.example.org', port: 993, user })),
  login('source', 'apple', (user) => ({ type: 'apple', user })),
  login('source', 'caldav', () => ({ type: 'caldav', host: 'server.example.org', port: 443 })),
  login('source', 'carddav', () => ({ type: 'carddav', host: 'server.example.org', port: 443 })),
  login('source', 'webdav', () => ({ type: 'webdav', host: 'server.example.org', port: 443 })),
  M365,
  { ...signIn('google', 'google'), creds: (subject) => ({ serviceAccountKey: KEY, subject }), values: (username) => ({ username, serviceAccountKey: KEY }) },
  { ...signIn('gmail', 'gmail'), creds: () => ({ appPassword: OLD }), values: (username) => ({ username, appPassword: NEW }) },
  {
    side: 'source',
    kind: 'box',
    config: (userId) => ({ type: 'box', userId }),
    creds: () => ({ ...CLIENT }),
    values: (userId) => ({ username: SAVED, userId, ...CLIENT }),
    override: 'userId',
  },
  login('target', 'imap', (user) => ({ type: 'imap-dav', host: 'server.example.org', port: 993, user })),
  login('target', 'jmap', (user) => ({ type: 'jmap', baseUrl: 'https://server.example.org:443', user })),
  ...['caldav', 'carddav', 'webdav', 'nextcloud', 'soverin', 'cirrux', 'infomaniak'].map((kind) =>
    login(
      'target',
      kind,
      () => ({ host: 'server.example.org', port: 443, useSsl: true }),
      kind === 'nextcloud' ? { url: 'https://server.example.org/remote.php/dav' } : {},
    ),
  ),
];
const named = (k: Kind) => `${k.side} ${k.kind}${k.creds(SAVED).serviceAccountKey ? ' with a key' : k.creds(SAVED).appPassword ? ' with an app password' : ''}`;
const table = (kinds: ReadonlyArray<Kind>) => kinds.map((k) => [named(k), k] as const);

/** The account and one migration on it, with its own copy of the name. */
async function inUse(k: Kind, more: { status?: string } = {}) {
  const on = await account(k.side, k.kind, k.config(SAVED), k.creds(SAVED), SAVED);
  const own = { [k.override ?? 'user']: SAVED, keepsWhatIsItsOwn: true };
  const mappingId = await migration(k.side, on, { ...(k.side === 'source' ? { override: own } : { targetOverride: own }), ...more });
  return { ...on, mappingId };
}

describe.each(table([...SIGN_INS, ...LOGINS]))('%s: another address, while nothing was copied', (_name, k) => {
  it('is taken, and every copy of it follows', async () => {
    signIns = { [NEW]: { address: TYPED } };
    const { id, mailbox, mappingId } = await inUse(k);
    const before = await mappingRow(mappingId);
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.rotated).toBe(true);

    // Asked, and measured, as what is stored from now on, not as what it was.
    expect(probed).toHaveLength(1);
    expect(JSON.stringify({ ...probed[0] })).not.toContain(SAVED === k.values(TYPED).username ? 'nobody' : SAVED);
    expect(probed[0]!.config).toEqual(k.config(TYPED));
    expect(measured).toEqual([k.config(TYPED)]);

    const row = await kept(id);
    expect(row.config).toEqual(k.config(TYPED));
    expect(await credsOf(id)).toEqual(probed[0]!.creds);
    if (k.creds(SAVED).username) expect(probed[0]!.creds.username).toBe(TYPED);
    if (k.creds(SAVED).subject) expect(probed[0]!.creds.subject).toBe(TYPED);
    // Named after its address when it was saved, so named after the right one now.
    expect(row.display_name).toBe(TYPED);
    expect((await one('SELECT primary_address FROM mailbox WHERE id = $1', [mailbox])).primary_address).toBe(TYPED);
    const after = await mappingRow(mappingId);
    const own = k.side === 'source' ? after.source_config_override : after.target_config_override;
    expect(own).toEqual({ [k.override ?? 'user']: TYPED, keepsWhatIsItsOwn: true });
    // Its name is the person's own, and what it is to the rest stays.
    expect({ ...after, source_config_override: 0, target_config_override: 0, updated_at: 0 }).toEqual({
      ...before,
      source_config_override: 0,
      target_config_override: 0,
      updated_at: 0,
    });
    expect(counted).toEqual([mappingId]);

    const [event] = await recorded();
    expect(event!.detail).toEqual({ connectionId: id, side: k.side, kind: k.kind, accountStored: true, addressChanged: true });
  });
});

describe.each(table(LOGINS))('%s: another address, once something was copied', (_name, k) => {
  it('is refused before anything is asked, in words, and nothing is changed', async () => {
    const { id, mailbox, mappingId } = await inUse(k);
    await copied(mappingId, 'calendar');
    const before = [await kept(id), await mappingRow(mappingId)];
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.error).toBe('address_not_changed');
    expect(res.body.fields).toEqual([k.override === 'userId' ? 'userId' : 'username']);
    for (const half of [res.body.message, res.body.messageNl]) {
      expect(half).toContain(SAVED);
      expect(half).toContain(TYPED);
    }
    // What to do instead, both ways round.
    expect(res.body.message).toMatch(/fill in ana@example\.org again/);
    expect(res.body.message).toMatch(/add it as an account of its own and start a new migration/);
    expect(res.body.message).toMatch(k.side === 'source' ? /copying from it has already begun/ : /copying into it has already begun/);
    expect(res.body.messageNl).toMatch(k.side === 'source' ? /kopiëren uit dit account is al begonnen/ : /kopiëren naar dit account is al begonnen/);
    expect(probed).toEqual([]);
    expect([await kept(id), await mappingRow(mappingId)]).toEqual(before);
    expect((await one('SELECT primary_address FROM mailbox WHERE id = $1', [mailbox])).primary_address).toBe(SAVED);
    // Somebody tried, which is recorded as every refused replacement is.
    const [event] = await recorded();
    expect(event!.detail).toEqual({ connectionId: id, side: k.side, kind: k.kind, accountStored: false, addressChanged: false });
    expect(counted).toEqual([]);
  });

  it('and an item that only failed counts too: its state does not tell whether a copy stands behind it', async () => {
    const { id, mappingId } = await inUse(k);
    await copied(mappingId, 'calendar');
    await sql(`UPDATE item SET status = 'failed'`);
    expect((await replace(id, k.values(TYPED))).body.error).toBe('address_not_changed');
  });

  it('and its own address is stored with the new way in, as before', async () => {
    const { id, mappingId } = await inUse(k);
    await copied(mappingId);
    await aPass(mappingId);
    const res = await replace(id, k.values(SAVED));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.rotated).toBe(true);
    expect((await kept(id)).config).toEqual(k.config(SAVED));
    const [event] = await recorded();
    expect(event!.detail).toEqual({ connectionId: id, side: k.side, kind: k.kind, accountStored: true });
    // The migration carries on from where it was: nothing of it is taken back.
    expect(counted).toEqual([]);
  });
});

describe.each(table(SIGN_INS))('%s: another address, once something was copied', (_name, k) => {
  /** Google is asked for what these hold by the address; the rest is the sign-in's own. */
  const askedByAddress = ['google', 'gmail', 'google_calendar', 'google_contacts'].includes(k.kind);

  it('is refused where the sign-in it had no longer works and the provider names no other address', async () => {
    signIns = { [NEW]: { address: TYPED } };
    const { id, mappingId } = await inUse(k);
    await copied(mappingId, 'file');
    const before = await kept(id);
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.error).toBe('address_not_changed');
    expect(res.body.message).toContain(SAVED);
    expect(res.body.message).toContain(TYPED);
    expect(await kept(id)).toEqual(before);
    expect((await recorded())[0]!.detail).toMatchObject({ accountStored: false, addressChanged: false });
  });

  it('is refused where the sign-in it had is somebody else’s', async () => {
    signIns = { [NEW]: { address: TYPED }, [OLD]: { address: SOMEBODY } };
    const { id, mappingId } = await inUse(k);
    await copied(mappingId, 'file');
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.error).toBe('address_not_changed');
    // Whose the old sign-in is, is nobody's to read here.
    expect(JSON.stringify(res.body)).not.toContain(SOMEBODY);
  });

  it('is taken where the sign-in it had is the same account’s, and what was copied counts on', async () => {
    signIns = { [NEW]: { address: TYPED }, [OLD]: { address: 'Anna@Example.org' } };
    const { id, mappingId } = await inUse(k);
    await copied(mappingId, 'file');
    await sql(`INSERT INTO cursor (tenant_id, mapping_id, folder_path, cursor_value) VALUES ($1, $2, 'files', '"at-42"')`, [TENANT, mappingId]);
    for (const domain of ['email', 'file']) {
      await sql(`INSERT INTO migration_discovery (tenant_id, mapping_id, domain, collections, items) VALUES ($1, $2, $3, 1, 12)`, [TENANT, mappingId, domain]);
    }
    if (askedByAddress) {
      // It may be copying the first calendar item under the old address now.
      await aPass(mappingId);
      const running = await replace(id, k.values(TYPED));
      expect(running.status, JSON.stringify(running.body)).toBe(409);
      expect(running.body.error).toBe('pass_running');
      expect((await kept(id)).config).toEqual(k.config(SAVED));
      await sql(`UPDATE run SET status = 'succeeded'`);
      await sql('TRUNCATE audit_log');
    } else {
      // It reads this account, as it will from now on, and may finish.
      await aPass(mappingId);
    }
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect((await kept(id)).config).toEqual(k.config(TYPED));
    expect((await mappingRow(mappingId)).source_config_override).toMatchObject({ user: TYPED });
    expect((await recorded())[0]!.detail).toMatchObject({ accountStored: true, addressChanged: true });
    // Its mail, calendars and contacts are asked for under another address
    // from now on, so those are counted, and read from their beginning.
    const counts = await sql('SELECT domain FROM migration_discovery WHERE mapping_id = $1 ORDER BY domain', [mappingId]);
    expect(counts.map((c) => c.domain)).toEqual(askedByAddress ? ['file'] : ['email', 'file']);
    expect(counted).toEqual(askedByAddress ? [mappingId] : []);
    expect(await sql('SELECT 1 FROM cursor WHERE mapping_id = $1', [mappingId])).toHaveLength(askedByAddress ? 0 : 1);
    expect(await sql('SELECT 1 FROM item WHERE mapping_id = $1', [mappingId])).toHaveLength(1);
  });

  it('is another account’s where somebody else signs in, and compared with the address typed', async () => {
    signIns = { [NEW]: { address: SOMEBODY } };
    const { id } = await inUse(k);
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.error).toBe('another_account');
    expect(res.body.message).toContain(SOMEBODY);
    expect(res.body.message).toContain(TYPED);
    expect((await kept(id)).config).toEqual(k.config(SAVED));
  });

  it('is no change where its own account signs in at last, and the sign-in it had was somebody else’s', async () => {
    // What a *Test* of such an account says to do: the address was right.
    signIns = { [NEW]: { address: SAVED }, [OLD]: { address: SOMEBODY } };
    const { id, mappingId } = await inUse(k);
    await copied(mappingId, 'file');
    const res = await replace(id, k.values(SAVED));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect((await credsOf(id)).refreshToken).toBe(NEW);
    expect(counted).toEqual([]);
  });

  if (askedByAddress) it('is refused at Google once anything was read under the old address by its name', async () => {
    // Google is asked for mail, calendars and contacts by the address, and
    // serves a calendar somebody shared. What was read under the old one was
    // that account's, whoever holds the sign-in now.
    for (const domain of ['email', 'calendar', 'contact']) {
      signIns = { [NEW]: { address: TYPED }, [OLD]: { address: TYPED } };
      const { id, mappingId } = await inUse(k);
      await copied(mappingId, domain);
      const res = await replace(id, k.values(TYPED));
      expect(res.status, `${domain} ${JSON.stringify(res.body)}`).toBe(409);
      expect(res.body.error, domain).toBe('address_not_changed');
      expect((await kept(id)).config, domain).toEqual(k.config(SAVED));
    }
  });

  if (k.kind === 'microsoft') it('is refused at Microsoft where only the address says so: it can be another account’s by now', async () => {
    // The old address is one of the new sign-in's: a successor's, as easily.
    signIns = { [NEW]: { address: TYPED, also: [SAVED] } };
    const { id, mappingId } = await inUse(k);
    await copied(mappingId, 'file');
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.error).toBe('address_not_changed');
    // And a personal and a work account can have the very same one.
    signIns = { [NEW]: { address: TYPED, tid: PERSONAL }, [OLD]: { address: TYPED } };
    expect((await replace(id, k.values(TYPED))).body.error).toBe('address_not_changed');
    expect((await kept(id)).config).toEqual(k.config(SAVED));

    // What the words say to do works: under the saved address it is taken.
    signIns = { [NEW]: { address: TYPED, also: [SAVED] } };
    expect((await replace(id, k.values(SAVED))).status).toBe(200);
  });

  it('asks nobody about the old sign-in while the address stays', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: { body?: unknown }) => {
      asked.push(String(init?.body ?? ''));
      return providers(url, init);
    });
    signIns = { [NEW]: { address: SAVED } };
    const { id, mappingId } = await inUse(k);
    await copied(mappingId, 'file');
    expect((await replace(id, k.values(SAVED))).status).toBe(200);
    expect(asked.join(' ')).toContain(NEW);
    expect(asked.join(' ')).not.toContain(OLD);
  });

  it('and is no name at all where it is no address: nothing could be compared', async () => {
    signIns = { [NEW]: { address: TYPED } };
    const { id } = await inUse(k);
    const res = await replace(id, k.values('the family'));
    expect(res.status, JSON.stringify(res.body)).toBe(400);
    expect(res.body).toMatchObject({ error: 'invalid_values', fields: ['username'] });
    expect(probed).toEqual([]);
  });
});

describe('what an account began under the old address is not carried to the new one', () => {
  it('the place it had read to, its count, its check and its list of shares go, on every migration that goes on', async () => {
    signIns = { [NEW]: { address: TYPED } };
    const k = SIGN_INS[0]!;
    const { id, mailbox, mappingId } = await inUse(k);
    const second = await migration('source', { mailbox }, { status: 'paused' });
    const over = await migration('source', { mailbox }, { status: 'done' });
    for (const m of [mappingId, second, over]) {
      await sql(`INSERT INTO cursor (tenant_id, mapping_id, folder_path, cursor_value) VALUES ($1, $2, 'INBOX', '"at-42"')`, [TENANT, m]);
      await sql(
        `INSERT INTO migration_discovery (tenant_id, mapping_id, domain, collections, items) VALUES ($1, $2, 'contact', 1, 12)`,
        [TENANT, m],
      );
      await sql(`INSERT INTO verification_run (tenant_id, mapping_id, state, finished_at) VALUES ($1, $2, 'done', now())`, [TENANT, m]);
      await sql(
        `INSERT INTO share_grant (tenant_id, mapping_id, grant_hash, subject, on_label, role, raw, verdict, verdict_target)
         VALUES ($1, $2, 'h', 'file', 'a folder', 'reader', '{}', 'manual', 'none')`,
        [TENANT, m],
      );
    }
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    // One that is over keeps the record of what it was.
    for (const left of ['cursor', 'migration_discovery', 'verification_run', 'share_grant']) {
      expect(await sql(`SELECT mapping_id FROM ${left} WHERE tenant_id = $1`, [TENANT]), left).toEqual([{ mapping_id: over }]);
    }
    expect([...counted].sort()).toEqual([mappingId, second].sort());
  });
});

describe('a pass of a migration on the account', () => {
  it.each(table([SIGN_INS[0]!, LOGINS[0]!, LOGINS.at(-1)!]))('%s: that runs is waited for, in words', async (_name, k) => {
    signIns = { [NEW]: { address: TYPED } };
    const { id, mappingId } = await inUse(k);
    await aPass(mappingId);
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.error).toBe('pass_running');
    // It may have copied something by then, so nothing is promised.
    expect(res.body.message).toMatch(/Try again once it is done\. If it has copied something by then, the account may have to stay as it is/);
    expect(res.body.messageNl).toMatch(/Probeer het opnieuw als die ronde klaar is\. Is er dan al iets gekopieerd, dan moet het account misschien blijven/);
    expect((await kept(id)).config).toEqual(k.config(SAVED));

    await sql(`UPDATE run SET status = 'succeeded'`);
    expect((await replace(id, k.values(TYPED))).status).toBe(200);
  });

  it.each([
    ['begins', aPass, 'pass_running'],
    ['copied its first item', (mappingId: string) => copied(mappingId, 'calendar'), 'address_not_changed'],
  ] as const)('that %s while the new sign-in is tested is seen before anything is stored', async (_what, happens, code) => {
    for (const k of [SIGN_INS[0]!, LOGINS[0]!, LOGINS.at(-1)!]) {
      signIns = { [NEW]: { address: TYPED } };
      const { id, mailbox, mappingId } = await inUse(k);
      meanwhile = async () => void (await happens(mappingId));
      const before = [await kept(id), await mappingRow(mappingId)];
      const res = await replace(id, k.values(TYPED));
      expect(res.status, JSON.stringify(res.body)).toBe(409);
      expect(res.body.error, k.kind).toBe(code);
      expect([await kept(id), await mappingRow(mappingId)], k.kind).toEqual(before);
      expect((await one('SELECT primary_address FROM mailbox WHERE id = $1', [mailbox])).primary_address).toBe(SAVED);
      meanwhile = async () => {};
    }
  });

  it.each(table([SIGN_INS[0]!, SIGN_INS[6]!, LOGINS[0]!, LOGINS.find((l) => l.kind === 'nextcloud')!]))(
    '%s: another address that is stored while a plain Reconnect is tested is not signed out of again',
    async (_name, k) => {
      signIns = { [NEW]: { address: SAVED }, another: { address: TYPED } };
      const { id } = await inUse(k);
      const change = { ...k.values(TYPED), ...(k.creds(SAVED).refreshToken ? { refreshToken: 'another' } : { password: 'another' }) };
      meanwhile = async () => {
        meanwhile = async () => {};
        expect((await replace(id, change)).status).toBe(200);
      };
      const res = await replace(id, k.values(SAVED));
      expect(res.status, JSON.stringify(res.body)).toBe(409);
      expect(res.body.error).toBe('changed_meanwhile');
      expect((await kept(id)).config).toEqual(k.config(TYPED));
      expect(JSON.stringify(await credsOf(id))).toContain('another');
    },
  );

  it('nor is the mailbox’s own login, or a tenant, that is stored meanwhile', async () => {
    const two = { username: 'AB12345', password: OLD, mailUsername: SAVED, mailPassword: OLD };
    const infomaniak = await account('target', 'infomaniak', { host: 'server.example.org', port: 443 }, two);
    const m365 = await account('source', 'o365', M365.config(SAVED), M365.creds(SAVED));
    for (const [id, plain, change, stored] of [
      [infomaniak.id, { host: 'server.example.org', port: '443', username: 'AB12345', password: NEW }, { mailUsername: TYPED, mailPassword: NEW }, { mailUsername: TYPED }],
      [m365.id, M365.values(SAVED), { tenantId: 'fabrikam.example' }, { tenantId: 'fabrikam.example' }],
    ] as const) {
      meanwhile = async () => {
        meanwhile = async () => {};
        expect((await replace(id, { ...plain, ...change })).status).toBe(200);
      };
      const res = await replace(id, plain);
      expect(res.status, JSON.stringify(res.body)).toBe(409);
      expect(res.body.error).toBe('changed_meanwhile');
      expect(await credsOf(id)).toMatchObject(stored);
    }
  });

  it('nor does what the provider said of a sign-in hold for the one that took its place meanwhile', async () => {
    // Signed in as the account that is typed now, until its own signs in at last.
    signIns = { [OLD]: { address: TYPED }, [NEW]: { address: TYPED }, own: { address: SAVED } };
    const k = SIGN_INS.at(-1)!;
    const { id, mappingId } = await inUse(k);
    await copied(mappingId, 'file');
    meanwhile = async () => {
      meanwhile = async () => {};
      expect((await replace(id, { ...k.values(SAVED), refreshToken: 'own' })).status).toBe(200);
    };
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.error).toBe('changed_meanwhile');
    // A pass that renews a sign-in stores another one too, so that is said as well.
    expect(res.body.message).toMatch(/or the sign-in it has, was changed or renewed/);
    expect(res.body.messageNl).toMatch(/of de aanmelding die het heeft, is gewijzigd of vernieuwd/);
    expect((await kept(id)).config).toEqual(k.config(SAVED));
    expect((await credsOf(id)).refreshToken).toBe('own');
  });

  it('and an address somebody else corrected meanwhile is not written over', async () => {
    signIns = { [NEW]: { address: TYPED } };
    const k = SIGN_INS[0]!;
    const { id } = await inUse(k);
    meanwhile = async () =>
      void (await sql(`UPDATE connection SET config = config || '{"user":"third@example.org"}'::jsonb WHERE id = $1`, [id]));
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.error).toBe('changed_meanwhile');
    expect((await kept(id)).config.user).toBe('third@example.org');
    expect((await credsOf(id)).refreshToken).toBe(OLD);
  });
});

describe('an address with a character nobody can see in it', () => {
  it('is put right by a plain Reconnect, in every place, whatever was copied', async () => {
    // Google was asked for mail, calendars and contacts under the address with it.
    const unseen = 'an\u200ba@example.org';
    signIns = { [NEW]: { address: SAVED } };
    const on = await account('source', 'google', { type: 'google', user: unseen, rootFolderId: 'a-folder' }, { ...CLIENT, refreshToken: OLD }, unseen);
    await sql('UPDATE mailbox SET primary_address = $2 WHERE id = $1', [on.mailbox, unseen]);
    const mappingId = await migration('source', on, { override: { user: unseen, rootFolderId: 'its-own' } });
    await copied(mappingId, 'file');
    await aPass(mappingId);
    const res = await replace(on.id, { username: SAVED, ...CLIENT, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(probed[0]!.config).toEqual({ type: 'google', user: SAVED, rootFolderId: 'a-folder' });
    const row = await kept(on.id);
    expect(row.config).toEqual({ type: 'google', user: SAVED, rootFolderId: 'a-folder' });
    expect(row.display_name).toBe(SAVED);
    expect((await one('SELECT primary_address FROM mailbox WHERE id = $1', [on.mailbox])).primary_address).toBe(SAVED);
    expect((await mappingRow(mappingId)).source_config_override).toEqual({ user: SAVED, rootFolderId: 'its-own' });
    // The same address, so nothing changed that a record would name.
    expect((await recorded())[0]!.detail).toMatchObject({ accountStored: true });
    expect((await recorded())[0]!.detail).not.toHaveProperty('addressChanged');
  });

  it('also where it stands in the settings alone, which mail is read under, and not beside the password', async () => {
    const k = LOGINS.find((l) => l.kind === 'apple')!;
    const on = await account('source', 'apple', k.config('an\u200ba@example.org'), k.creds(SAVED));
    await copied(await migration('source', on));
    expect((await replace(on.id, k.values(SAVED))).status).toBe(200);
    expect((await kept(on.id)).config).toEqual(k.config(SAVED));
  });
});

/**
 * A Dropbox account and a single Google Drive one kept no address until
 * 2026-12-23, so there is none to compare with, and the sign-in the account
 * has is all that says whose files were copied.
 */
describe.each(table(SIGN_INS.filter((k) => k.kind === 'dropbox' || k.kind === 'google_drive')))(
  '%s saved without an address',
  (_name, k) => {
    const saved = async () => {
      const { user: _none, ...config } = k.config(SAVED);
      const on = await account('source', k.kind, config, k.creds(SAVED));
      return { id: on.id, config, mappingId: await migration('source', on) };
    };
    const readSoFar = (mappingId: string) =>
      sql(`INSERT INTO cursor (tenant_id, mapping_id, folder_path, cursor_value) VALUES ($1, $2, 'files', '"at-42"')`, [TENANT, mappingId]);
    const places = (mappingId: string) => sql('SELECT 1 FROM cursor WHERE mapping_id = $1', [mappingId]);

    it('takes nobody else’s sign-in once something was copied, whatever is typed beside it', async () => {
      signIns = { [NEW]: { address: TYPED }, [OLD]: { address: SOMEBODY } };
      const { id, mappingId } = await saved();
      await copied(mappingId, 'file');
      const before = [await kept(id), await mappingRow(mappingId)];
      for (const typed of [TYPED, 'the family']) {
        const res = await replace(id, k.values(typed));
        expect(res.status, JSON.stringify(res.body)).toBe(409);
        expect(res.body.error).toBe('address_not_changed');
        expect(res.body.fields).toEqual(['username']);
        // Who signed in now, and where to read whose it was, which is not said here.
        expect(res.body.message).toContain(TYPED);
        expect(res.body.message).toMatch(/Press Test/);
        expect(res.body.messageNl).toContain(TYPED);
        expect(res.body.messageNl).toMatch(/Druk op Testen/);
        expect(JSON.stringify(res.body)).not.toContain(SOMEBODY);
        expect([await kept(id), await mappingRow(mappingId)]).toEqual(before);
      }
      // No address was asked to change, since it has none.
      expect((await recorded())[0]!.detail).toEqual({ connectionId: id, side: 'source', kind: k.kind, accountStored: false });
    });

    it.each([
      ['its own account signs in again', { [OLD]: { address: 'Anna@Example.org' } }, async () => {}],
      // Nobody says whose it was, so the page showed the person who signed in, and asked.
      ['its sign-in no longer works and something was copied', {}, (m: string) => copied(m, 'file')],
      ['its sign-in no longer works and a pass runs', {}, aPass],
    ])('goes on where %s, and keeps the address', async (_when, old, soFar) => {
      signIns = { [NEW]: { address: TYPED }, ...old };
      const { id, config, mappingId } = await saved();
      await soFar(mappingId);
      await readSoFar(mappingId);
      const before = await mappingRow(mappingId);
      const res = await replace(id, k.values(TYPED));
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect((await kept(id)).config).toEqual({ ...config, user: TYPED });
      expect((await credsOf(id)).refreshToken).toBe(NEW);
      // A plain *Reconnect*: the migration goes on from where it was.
      expect(await mappingRow(mappingId)).toEqual(before);
      expect(await places(mappingId)).toHaveLength(1);
      expect(counted).toEqual([]);
    });

    it.each([
      ['somebody else’s', { [OLD]: { address: SOMEBODY } }],
      ['nobody can say whose', {}],
    ])('begins again where nothing was copied and the sign-in it had is %s', async (_whose, old) => {
      // How far the old account was read says nothing of this one: a place in
      // Drive is a number, and what is older would be passed over in silence.
      signIns = { [NEW]: { address: TYPED }, ...old };
      const { id, config, mappingId } = await saved();
      await readSoFar(mappingId);
      const res = await replace(id, k.values(TYPED));
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect((await kept(id)).config).toEqual({ ...config, user: TYPED });
      expect(await places(mappingId)).toEqual([]);
      expect(counted).toEqual([mappingId]);
    });

    it('waits for a pass that may be copying the first of somebody else’s', async () => {
      signIns = { [NEW]: { address: TYPED }, [OLD]: { address: SOMEBODY } };
      const { id, config, mappingId } = await saved();
      await aPass(mappingId);
      const res = await replace(id, k.values(TYPED));
      expect(res.status, JSON.stringify(res.body)).toBe(409);
      expect(res.body.error).toBe('pass_running');
      expect((await kept(id)).config).toEqual(config);
    });
  },
);

describe('the same name, typed another way', () => {
  it('is no other address in capitals, nor with Gmail’s dots, but a login that is no address is only itself', async () => {
    const dav = LOGINS.find((l) => named(l) === 'target webdav')!;
    const gmail = SIGN_INS.find((s) => s.kind === 'gmail')!;
    signIns = { [NEW]: { address: 'a.na@gmail.com' } };
    for (const [k, was, typed, status] of [
      [dav, 'ana@example.org', 'Ana@Example.org', 200],
      [dav, 'ana@gmail.com', 'a.na@gmail.com', 409],
      [dav, 'jan', 'Jan', 409],
      [gmail, 'ana@gmail.com', 'A.na+old@googlemail.com', 200],
    ] as const) {
      const on = await account(k.side, k.kind, k.config(was), k.creds(was));
      await copied(await migration(k.side, on));
      const res = await replace(on.id, k.values(typed));
      expect(res.status, `${was} ${typed} ${JSON.stringify(res.body)}`).toBe(status);
      // Google's settings keep the spelling its calendars were listed under.
      expect((await kept(on.id)).config).toEqual(k.config(was));
    }
  });
});

describe('an account whose settings and credentials name two logins, from a replacement before this', () => {
  it('is the one its settings name, where its mail is read: the list says that one, and so does the comparison', async () => {
    const k = LOGINS[0]!;
    const { id, mappingId } = await inUse(k);
    await sql('UPDATE connection SET secret_ref = $2 WHERE id = $1', [id, sealed({ username: SOMEBODY, password: OLD })]);
    await copied(mappingId);
    const [row] = (await request(app).get('/api/connections')).body.connections.filter((c: { id: string }) => c.id === id);
    expect(row.savedAs).toEqual({ username: SAVED });
    expect((await replace(id, k.values(SOMEBODY))).body.error).toBe('address_not_changed');
    // And its own, with a new password, makes the two one again.
    expect((await replace(id, k.values(SAVED))).status).toBe(200);
    expect(await credsOf(id)).toMatchObject({ username: SAVED, password: NEW });
  });
});

describe('an account that goes under two names, from a replacement that changed the one beside its password alone', () => {
  /** Under SAVED in its settings and TYPED beside its password or key, with one item of these. */
  const twoNames = async (k: Kind, ...domains: string[]) => {
    const on = await inUse(k);
    await sql('UPDATE connection SET secret_ref = $2 WHERE id = $1', [on.id, sealed(k.creds(TYPED))]);
    for (const domain of domains) await copied(on.mappingId, domain);
    return on;
  };
  const savedAsNow = async (id: string) =>
    ((await request(app).get('/api/connections')).body.connections as Array<{ id: string; savedAs: unknown }>).find((c) => c.id === id)!.savedAs;
  const byKey = LOGINS.find((l) => l.kind === 'google')!;
  const byPassword = LOGINS.filter((l) => l.kind === 'apple' || l.kind === 'jmap');

  it.each(table([...byPassword, byKey]))('%s: takes a new password, or key, for the login it has, and leaves each where it is', async (_name, k) => {
    const { id } = await twoNames(k, 'email', 'calendar', 'task', 'file');
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect((await kept(id)).config).toEqual(k.config(SAVED));
    expect((await recorded())[0]!.detail).not.toHaveProperty('addressChanged');
    // What the panel opens with is the name the page has shown for it.
    expect(await savedAsNow(id)).toEqual({ username: k === byKey ? SAVED : TYPED });
  });

  /** What is typed, what was copied, and the name that goes by where the account keeps it. */
  const each: ReadonlyArray<readonly [string, Kind, string, string, string | null]> = [
    // Mail goes by the one in the settings, and the rest by the one beside the password.
    ...byPassword.flatMap((k): Array<readonly [string, Kind, string, string, string | null]> => [
      [named(k), k, SAVED, 'calendar', TYPED],
      [named(k), k, SAVED, 'email', null],
      [named(k), k, SOMEBODY, 'email', SAVED],
      [named(k), k, SOMEBODY, 'calendar', TYPED],
    ]),
    // Files go by the key's own, and the rest by the one in the settings.
    [named(byKey), byKey, SAVED, 'file', TYPED],
    [named(byKey), byKey, SAVED, 'task', null],
    [named(byKey), byKey, SOMEBODY, 'task', SAVED],
    [named(byKey), byKey, SOMEBODY, 'file', TYPED],
  ];
  it.each(each)('%s: goes by what the name it leaves carries (%#)', async (_name, k, typed, domain, keptAs) => {
    const { id, mappingId } = await twoNames(k, domain);
    const before = await credsOf(id);
    const res = await replace(id, k.values(typed));
    expect(res.status, JSON.stringify(res.body)).toBe(keptAs === null ? 200 : 409);
    if (keptAs !== null) {
      expect(res.body.error).toBe('address_not_changed');
      expect(res.body.message).toContain(`saved as ${keptAs}`);
      expect(await credsOf(id)).toEqual(before);
      return;
    }
    // One again, in every place, and only what goes elsewhere begins again.
    expect((await kept(id)).config).toEqual(k.config(typed));
    expect(await savedAsNow(id)).toEqual({ username: typed });
    expect(counted).toEqual([mappingId]);
  });

  it('and is one again under a third, in every place, while nothing was copied', async () => {
    for (const k of [...byPassword, byKey]) {
      const { id, mailbox, mappingId } = await twoNames(k);
      expect((await replace(id, k.values(SOMEBODY))).status, k.kind).toBe(200);
      const row = await kept(id);
      expect(row.config).toEqual(k.config(SOMEBODY));
      expect(row.display_name).toBe(SOMEBODY);
      expect((await one('SELECT primary_address FROM mailbox WHERE id = $1', [mailbox])).primary_address).toBe(SOMEBODY);
      const m = await mappingRow(mappingId);
      expect(k.side === 'source' ? m.source_config_override : m.target_config_override).toMatchObject({ user: SOMEBODY });
    }
  });

  it.each([
    [TYPED, 'task', 409],
    [TYPED, 'file', 200],
    [SAVED, 'task', 200],
    [SAVED, 'file', 409],
  ])('and a sign-in in place of its key is read for all of it: %s, with something of %s copied', async (who, domain, status) => {
    signIns = { [NEW]: { address: who } };
    const { id } = await twoNames(byKey, domain);
    const res = await replace(id, { username: who, ...CLIENT, refreshToken: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    if (status === 409) expect(res.body.error).toBe('address_not_changed');
    else expect((await kept(id)).config).toEqual(byKey.config(who));
  });

  it('nor does an app password in place of its key keep a name of its own beside it', async () => {
    const on = await account('source', 'gmail', { type: 'gmail', user: SAVED }, { serviceAccountKey: KEY, subject: TYPED });
    await copied(await migration('source', on));
    const res = await replace(on.id, { username: TYPED, appPassword: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.message).toContain(`saved as ${SAVED}`);
  });
});

describe('a migration that names somebody else on a shared account', () => {
  it('keeps the name it has: only copies of the old address change', async () => {
    const k = LOGINS.find((l) => l.kind === 'google')!;
    const { id, mailbox } = await inUse(k);
    const second = await migration('source', { mailbox }, { override: { user: SOMEBODY } });
    expect((await replace(id, k.values(TYPED))).status).toBe(200);
    expect((await mappingRow(second)).source_config_override).toEqual({ user: SOMEBODY });
  });

  it('and what it copied counts too: its mail is read under the account’s own address', async () => {
    const k = LOGINS.find((l) => l.kind === 'google')!;
    const { id, mailbox } = await inUse(k);
    await copied(await migration('source', { mailbox }, { override: { user: SOMEBODY } }));
    expect((await replace(id, k.values(TYPED))).body.error).toBe('address_not_changed');
  });
});

describe('the mailbox login a destination keeps beside its own', () => {
  const stored = { username: 'AB12345', password: OLD, mailUsername: SAVED, mailPassword: OLD };
  const typed = { host: 'sync.example.org', port: '443', username: 'AB12345', password: NEW };

  it('goes by the same rule: its mail is written there', async () => {
    const on = await account('target', 'infomaniak', { host: 'sync.example.org', port: 443 }, stored);
    const mappingId = await migration('target', on);
    await copied(mappingId);
    const res = await replace(on.id, { ...typed, mailUsername: TYPED, mailPassword: NEW });
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body).toMatchObject({ error: 'address_not_changed', fields: ['mailUsername'] });
    expect(await credsOf(on.id)).toEqual(stored);
    // Which one it has is on no page, so not in an answer to any password either.
    expect(JSON.stringify(res.body)).not.toContain(SAVED);
    expect(res.body.message).toMatch(/leave Mailbox address and Mailbox password empty/);
    expect(res.body.messageNl).toMatch(/laat Adres van de mailbox en Wachtwoord van de mailbox dan leeg/);

    // Its own login with a new password, and none typed at all, go as before.
    expect((await replace(on.id, { ...typed, mailUsername: SAVED, mailPassword: NEW })).status).toBe(200);
    expect((await replace(on.id, typed)).status).toBe(200);
    expect(await credsOf(on.id)).toMatchObject({ mailUsername: SAVED, mailPassword: NEW });
  });

  it.each([
    ['the mailbox’s, with mail in it', 'email', { mailUsername: TYPED, mailPassword: NEW }, 409],
    ['the mailbox’s, with calendars alone in the account', 'calendar', { mailUsername: TYPED, mailPassword: NEW }, 200],
    ['the account’s, with calendars in it', 'calendar', { username: 'CD67890' }, 409],
    ['the account’s, with mail alone in the mailbox', 'email', { username: 'CD67890' }, 200],
  ])('each goes by what it carries: %s', async (_which, domain, another, status) => {
    const on = await account('target', 'infomaniak', { host: 'sync.example.org', port: 443 }, stored);
    const mappingId = await migration('target', on);
    await copied(mappingId, domain);
    for (const counts of ['email', 'calendar']) {
      await sql(`INSERT INTO migration_discovery (tenant_id, mapping_id, domain, collections, items) VALUES ($1, $2, $3, 1, 12)`, [TENANT, mappingId, counts]);
    }
    const res = await replace(on.id, { ...typed, ...another });
    expect(res.status, JSON.stringify(res.body)).toBe(status);
    expect(counted).toEqual(status === 200 ? [mappingId] : []);
    // Only what goes elsewhere from now on is counted again.
    const left = await sql('SELECT domain FROM migration_discovery WHERE mapping_id = $1 ORDER BY domain', [mappingId]);
    expect(left.map((c) => c.domain)).toEqual(status === 200 ? [domain] : ['calendar', 'email']);
  });

  it('and changes while nothing was copied', async () => {
    const on = await account('target', 'infomaniak', { host: 'sync.example.org', port: 443 }, stored);
    await migration('target', on);
    expect((await replace(on.id, { ...typed, mailUsername: TYPED, mailPassword: NEW })).status).toBe(200);
    expect(await credsOf(on.id)).toMatchObject({ mailUsername: TYPED });
  });
});

describe('a Microsoft 365 account’s tenant', () => {
  const OTHER = 'fabrikam.example';
  const viaImap: Kind = { ...M365, config: (user) => ({ type: 'imap-oauth2', user }), override: 'user' };

  it.each([
    ['through Graph', M365, true],
    ['through IMAP', viaImap, false],
  ] as const)('%s: is stored where it is read, while nothing was copied, and asked there at once', async (_how, k, inTheSettings) => {
    const { id, mappingId } = await inUse(k);
    const res = await replace(id, { ...k.values(SAVED), tenantId: OTHER });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const config = { ...k.config(SAVED), ...(inTheSettings ? { tenantId: OTHER } : {}) };
    expect(probed[0]).toMatchObject({ config, creds: { tenantId: OTHER } });
    expect((await kept(id)).config).toEqual(config);
    expect((await credsOf(id)).tenantId).toBe(OTHER);
    expect(counted).toEqual([mappingId]);
    expect((await recorded())[0]!.detail).toEqual({ connectionId: id, side: 'source', kind: 'o365', accountStored: true, tenantChanged: true });
  });

  it.each([
    ['through Graph', M365],
    ['through IMAP', viaImap],
  ] as const)('%s: is refused in words once something was copied', async (_how, k) => {
    const { id, mappingId } = await inUse(k);
    await copied(mappingId);
    const res = await replace(id, { ...k.values(SAVED), tenantId: OTHER });
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body).toMatchObject({ error: 'address_not_changed', fields: ['tenantId'] });
    for (const half of [res.body.message, res.body.messageNl]) {
      expect(half).toContain('contoso.example');
      expect(half).toContain(OTHER);
    }
    expect(probed).toEqual([]);
    expect((await credsOf(id)).tenantId).toBe('contoso.example');
    expect((await recorded())[0]!.detail).toMatchObject({ accountStored: false, tenantChanged: false });

    // The same one in capitals is the same one.
    expect((await replace(id, { ...k.values(SAVED), tenantId: 'Contoso.Example' })).status).toBe(200);
  });

  it('with a space after it: the same one typed again is kept without it', async () => {
    const k: Kind = { ...M365, config: (mailbox) => ({ type: 'graph-mail', tenantId: 'contoso.example ', mailbox }) };
    const { id, mappingId } = await inUse(k);
    await copied(mappingId);
    expect((await replace(id, M365.values(SAVED))).status).toBe(200);
    expect(probed[0]!.config.tenantId).toBe('contoso.example');
    expect((await kept(id)).config.tenantId).toBe('contoso.example');
  });

  it('stored in a form that is refused now: the right one ends that, whatever was copied, under the same address', async () => {
    const malformed = 'contoso.example/';
    const k: Kind = { ...M365, config: (mailbox) => ({ type: 'graph-mail', tenantId: malformed, mailbox }), creds: (username) => ({ username, tenantId: malformed, ...CLIENT }) };
    const { id, mappingId } = await inUse(k);
    await copied(mappingId);
    const both = await replace(id, { ...k.values(TYPED), tenantId: 'contoso.example' });
    expect(both.status, 'not under another address as well').toBe(409);
    const res = await replace(id, { ...k.values(SAVED), tenantId: 'contoso.example' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(probed[0]!.config.tenantId).toBe('contoso.example');
    expect((await kept(id)).config.tenantId).toBe('contoso.example');
    // The same address, so the same mailbox: it goes on from where it was.
    expect(counted).toEqual([]);
  });

  describe('of an account that signs in', () => {
    const k = SIGN_INS.find((s) => s.kind === 'microsoft')!;
    const at = (tenantId: string): Kind => ({ ...k, creds: () => ({ ...CLIENT, refreshToken: OLD, tenantId }) });

    it('is taken once something was copied where the sign-in it has is the same account’s, and refused where that one no longer works', async () => {
      signIns = { [NEW]: { address: SAVED }, [OLD]: { address: SAVED } };
      const { id, mappingId } = await inUse(at('contoso.example'));
      await copied(mappingId, 'file');
      const res = await replace(id, { ...k.values(SAVED), tenantId: OTHER });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect((await credsOf(id)).tenantId).toBe(OTHER);
      // The same address is no proof: another directory can have it too.
      signIns = { another: { address: SAVED } };
      const back = await replace(id, { ...k.values(SAVED), refreshToken: 'another', tenantId: 'contoso.example' });
      expect(back.status, JSON.stringify(back.body)).toBe(409);
      expect(back.body).toMatchObject({ error: 'address_not_changed', fields: ['tenantId'] });
      expect(back.body.message).toMatch(/with the tenant fabrikam\.example.+fill in fabrikam\.example again/);
    });

    it('and where it no longer works, the directory the new one is in can say that it is the same', async () => {
      const throughAnother = { ...k.values(SAVED), clientId: 'another-app', clientSecret: 'its-secret' };
      for (const [saved, now, status] of [
        [DIRECTORY, { address: SAVED }, 200],
        ['ABCDEF12-3456-4789-8ABC-DEF123456789', { address: 'a.jansen@example.org', also: [SAVED], tid: 'abcdef12-3456-4789-8abc-def123456789' }, 200],
        [PERSONAL, { address: SAVED }, 409],
        [DIRECTORY, { address: SAVED, tid: PERSONAL }, 409],
        // A domain is in one directory, and so is a sign-in name under it, but for a personal account.
        ['Example.org', { address: SAVED }, 200],
        ['example.org', { address: SAVED, tid: PERSONAL }, 409],
        ['contoso.example', { address: SAVED }, 409],
        // What is asked where none is saved.
        ['common', { address: SAVED }, 200],
      ] as const) {
        signIns = { [NEW]: now as never };
        const { id, mappingId } = await inUse(at(saved));
        await copied(mappingId, 'file');
        const res = await replace(id, throughAnother);
        expect(res.status, `${saved} ${JSON.stringify(now)} ${JSON.stringify(res.body)}`).toBe(status);
        expect((await credsOf(id)).tenantId).toBe(status === 200 ? undefined : saved);
        // Nothing else is asked for: the migration goes on from where it was.
        expect(counted).toEqual([]);
      }
    });

    it('and one stored in a form nobody can be asked at any more ends with the right one, and with no guest or personal account', async () => {
      for (const [now, tenant, status] of [
        [{ address: SAVED }, 'contoso.example', 200],
        // As a plain *Reconnect* takes it: by any address Microsoft names.
        [{ address: 'a.jansen@example.org', also: [SAVED] }, 'contoso.example', 200],
        [{ address: 'ana_example.org#EXT#@contoso.example', also: [SAVED] }, 'contoso.example', 409],
        [{ address: SAVED, tid: PERSONAL }, 'contoso.example', 409],
        [{ address: SAVED, tid: PERSONAL }, '', 409],
      ] as const) {
        signIns = { [NEW]: now as never };
        const { id, mappingId } = await inUse(at('contoso.example/'));
        await copied(mappingId, 'file');
        const throughAnother: Record<string, string> =
          tenant === '' ? { clientId: 'another-app', clientSecret: 'its-secret' } : { tenantId: tenant };
        const res = await replace(id, { ...k.values(SAVED), ...throughAnother });
        expect(res.status, `${JSON.stringify([now, tenant])} ${JSON.stringify(res.body)}`).toBe(status);
        if (status === 200) continue;
        expect(res.body).toMatchObject({ error: 'address_not_changed', fields: ['tenantId'] });
        expect(res.body.message).toMatch(/fill in its right tenant and sign in with the same account as before/);
        expect(res.body.messageNl).toMatch(/vul dan de juiste tenant in en meld u aan met hetzelfde account als eerst/);
      }
    });

    it('and one that is dropped with another app is a change as well', async () => {
      const throughAnother = { ...k.values(SAVED), clientId: 'another-app', clientSecret: 'its-secret' };
      for (const [before, items, status] of [
        [null, false, 200],
        [null, true, 409],
        [{ address: SAVED }, true, 200],
        [{ address: 'ana_example.org#EXT#@contoso.example' }, true, 409],
      ] as const) {
        signIns = { [NEW]: { address: SAVED }, ...(before ? { [OLD]: before } : {}) };
        const { id, mappingId } = await inUse(at('contoso.example'));
        if (items) await copied(mappingId, 'file');
        const res = await replace(id, throughAnother);
        expect(res.status, `${JSON.stringify([before, items])} ${JSON.stringify(res.body)}`).toBe(status);
        expect((await credsOf(id)).tenantId).toBe(status === 200 ? undefined : 'contoso.example');
        if (status === 200) continue;
        expect(res.body).toMatchObject({ error: 'address_not_changed', fields: ['tenantId'] });
        expect(res.body.message).toMatch(/with the tenant contoso\.example.+the same account without a tenant.+fill in contoso\.example again/);
        expect(res.body.messageNl).toMatch(/met de tenant contoso\.example.+zonder tenant hetzelfde account.+vul dan weer contoso\.example in/);
      }
    });

    it('and refused where that address is only one the directory knows it by: a guest there has other files', async () => {
      signIns = { [NEW]: { address: 'ana_example.org#EXT#@fabrikam.example', also: [SAVED] } };
      const { id, mappingId } = await inUse(at('contoso.example'));
      await copied(mappingId, 'file');
      const res = await replace(id, { ...k.values(SAVED), tenantId: OTHER });
      expect(res.status, JSON.stringify(res.body)).toBe(409);
      expect(res.body).toMatchObject({ error: 'address_not_changed', fields: ['tenantId'] });
      expect((await credsOf(id)).tenantId).toBe('contoso.example');
    });

    it('and one typed where none was saved goes by the same rule', async () => {
      const guest = { address: 'ana_example.org#EXT#@fabrikam.example', also: [SAVED] };
      for (const [now, before, items, status] of [
        [guest, null, false, 200],
        [guest, null, true, 409],
        [guest, { address: SAVED }, true, 409],
        [{ address: SAVED }, null, true, 409],
        [{ address: SAVED }, { address: SAVED }, true, 200],
        [{ address: SAVED, tid: PERSONAL }, { address: SAVED }, true, 409],
        [{ address: 'a.jansen@example.org', also: [SAVED] }, null, true, 409],
        [{ address: 'a.jansen@example.org', also: [SAVED] }, { address: 'a.jansen@example.org' }, true, 200],
      ] as const) {
        signIns = { [NEW]: now as never, ...(before ? { [OLD]: before } : {}) };
        const { id, mappingId } = await inUse(k);
        if (items) await copied(mappingId, 'file');
        const res = await replace(id, { ...k.values(SAVED), tenantId: OTHER });
        expect(res.status, `${JSON.stringify([now, before, items])} ${JSON.stringify(res.body)}`).toBe(status);
        expect((await credsOf(id)).tenantId).toBe(status === 200 ? OTHER : undefined);
        if (status === 200) continue;
        expect(res.body).toMatchObject({ error: 'address_not_changed', fields: ['tenantId'] });
        expect(res.body.message).toMatch(/saved without a tenant.+leave the tenant empty/);
        expect(res.body.messageNl).toMatch(/zonder tenant.+laat de tenant dan leeg/);
      }
    });

    it('and one left out is kept, as before', async () => {
      signIns = { [NEW]: { address: SAVED } };
      const { id, mappingId } = await inUse(at('contoso.example'));
      await copied(mappingId, 'file');
      expect((await replace(id, k.values(SAVED))).status).toBe(200);
      expect((await credsOf(id)).tenantId).toBe('contoso.example');
    });
  });
});

describe('a migration on the account that starts over, or did (workplan 0190)', () => {
  const NOW = new Date('2027-01-02T10:00:00Z');
  const COUNTED_AT = '2027-01-02T10:05:00.000Z';
  const inTheBooks = <T>(mappingId: string, run: (of: StartOverOf) => Promise<T>) => withTenant(driver, TENANT, (db) => run(startOverOf(db, TENANT, mappingId)));
  /** Its copies were counted, and the count waits for its owner. */
  const counts = (mappingId: string) =>
    inTheBooks(mappingId, async (of) => {
      await orderStartOver(of, { kinds: ['file'] }, NOW);
      await noteStartOverCounted(of, { of: (await startOverOrdered(of))!.at, kinds: { file: { goes: 2, alreadyGone: 0, stays: {}, done: true } }, endedAt: COUNTED_AT });
    });
  /** All of it was removed, as the removal writes it: so many bytes of each kind, in its own entry. No pass took those over yet. */
  const startedOver = async (mappingId: string, bytes: Partial<Record<DiscoveryDomain, number>>) => {
    await counts(mappingId);
    const kinds = Object.fromEntries(Object.entries(bytes).map(([domain, n]) => [domain, { goes: 2, alreadyGone: 0, stays: {}, bytes: n, done: true as const }]));
    await inTheBooks(mappingId, async (of) => {
      await confirmStartOver(of, { countedAt: COUNTED_AT, goes: 2 }, NOW);
      await noteStartedOver(of);
      await noteStartOverRemoved(of, { of: (await startOverOrdered(of))!.confirmed!.at, kinds, endedAt: '2027-01-02T11:00:00.000Z' });
    });
  };
  const order = (mappingId: string) => inTheBooks(mappingId, async (of) => JSON.stringify([await startOverOrdered(of), await readStartOver(of)]));
  const mayComeAgain = (mappingId: string) => inTheBooks(mappingId, bytesToCopyAgain);
  const google = SIGN_INS[0]!;
  const ofAPassword = LOGINS.filter(({ kind }) => kind === 'imap' || kind === 'nextcloud');

  it.each(table([google, ...ofAPassword]))('%s: another address is refused while it does, and the order stands as it was', async (_name, k) => {
    signIns = { [OLD]: { address: TYPED }, [NEW]: { address: TYPED } };
    const { id, mappingId } = await inUse(k, { status: 'paused' });
    await copied(mappingId, 'file');
    await counts(mappingId);
    const before = [await kept(id), await mappingRow(mappingId), await order(mappingId)];
    const res = await replace(id, k.values(TYPED));
    expect([res.status, res.body.error, res.body.fields]).toEqual([409, 'starting_over', ['username']]);
    // What to do, and that the account as it is can be reconnected all the same.
    expect(res.body.message).toMatch(/is starting over, so nothing was changed\. Try again once that is done, or once you have pressed Stop there\. .+ fill in ana@example\.org again\./);
    expect(res.body.messageNl).toMatch(/begint opnieuw\. Daarom is er niets gewijzigd\. Probeer het nog een keer als dat klaar is, of als u daar op Stoppen hebt gedrukt\. .+ vul dan weer ana@example\.org in\./);
    // Before anybody was asked anything.
    expect(probed).toEqual([]);
    expect([await kept(id), await mappingRow(mappingId), await order(mappingId)]).toEqual(before);
    expect((await recorded())[0]!.detail).toEqual({ connectionId: id, side: k.side, kind: k.kind, accountStored: false, addressChanged: false });
  });

  it('and where somebody had it start over while the new sign-in was tested', async () => {
    signIns = { [OLD]: { address: TYPED }, [NEW]: { address: TYPED } };
    const { id, mappingId } = await inUse(google, { status: 'paused' });
    await copied(mappingId, 'file');
    meanwhile = () => counts(mappingId);
    expect((await replace(id, google.values(TYPED))).body.error).toBe('starting_over');
    expect((await kept(id)).config).toEqual(google.config(SAVED));
    expect((await inTheBooks(mappingId, readStartOver))?.state).toBe('counted');
  });

  it.each(table([google, ...ofAPassword]))('%s: a new way in to the account as it is saved goes as before, and the order goes on', async (_name, k) => {
    signIns = { [OLD]: { address: SAVED }, [NEW]: { address: SAVED } };
    const { id, mappingId } = await inUse(k, { status: 'paused' });
    await copied(mappingId, 'file');
    await counts(mappingId);
    const before = await order(mappingId);
    const res = await replace(id, k.values(SAVED));
    expect([res.status, res.body.rotated]).toEqual([200, true]);
    expect(await order(mappingId)).toBe(before);
  });

  it('once it was stopped the address goes by the rule again', async () => {
    signIns = { [OLD]: { address: TYPED }, [NEW]: { address: TYPED } };
    const { id, mappingId } = await inUse(google, { status: 'paused' });
    await copied(mappingId, 'file');
    await counts(mappingId);
    await inTheBooks(mappingId, (of) => stopStartOver(of, NOW));
    expect((await replace(id, google.values(TYPED))).body.rotated).toBe(true);
  });

  it('what was counted once may still come again uncounted, under another address of the same account (ADR-0014)', async () => {
    signIns = { [OLD]: { address: TYPED }, [NEW]: { address: TYPED } };
    const { id, mappingId } = await inUse(google, { status: 'paused' });
    await startedOver(mappingId, { email: 5_000, file: 100_000_000_000 });
    expect((await replace(id, google.values(TYPED))).body.rotated).toBe(true);
    expect(await mayComeAgain(mappingId)).toEqual({ email: 5_000, file: 100_000_000_000 });
  });

  it.each(table([google, ...ofAPassword]))('%s: and nothing of it from or to another account, whose first copies count', async (_name, k) => {
    signIns = { [OLD]: { address: SAVED }, [NEW]: { address: TYPED } };
    const { id, mappingId } = await inUse(k, { status: 'paused' });
    await startedOver(mappingId, { email: 5_000, file: 100_000_000_000 });
    expect((await replace(id, k.values(TYPED))).body.rotated).toBe(true);
    expect(await mayComeAgain(mappingId)).toEqual({});
  });
});

describe('the doors that guard Reconnect guard this', () => {
  const k = SIGN_INS[0]!;

  it('an organisation the operator holds: refused, and a plain Reconnect goes as before', async () => {
    signIns = { [NEW]: { address: TYPED }, again: { address: SAVED } };
    const { id } = await inUse(k);
    await sql(`INSERT INTO organisation_hold (tenant_id, message, started_by) VALUES ($1, 'We kijken iets na.', 'the operator')`, [TENANT]);
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body).toMatchObject({ error: 'organisation_held', message: 'We kijken iets na.' });
    expect(probed).toEqual([]);
    expect((await kept(id)).config).toEqual(k.config(SAVED));
    expect((await replace(id, { ...k.values(SAVED), refreshToken: 'again' })).status).toBe(200);
  });

  it('a closed organisation', async () => {
    const { id } = await inUse(k);
    await sql(`UPDATE tenant SET status = 'closed' WHERE id = $1`, [TENANT]);
    const res = await replace(id, k.values(TYPED));
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('account_closed');
    expect(probed).toEqual([]);
  });

  it('an account a person signed in to through their own link, on a migration of theirs', async () => {
    signIns = { [NEW]: { address: TYPED }, again: { address: SAVED } };
    const { id, mappingId } = await inUse(k);
    await sql(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, 'Kim')`, [PERSON, TENANT]);
    await sql('INSERT INTO person_migration (person_id, mapping_id, tenant_id) VALUES ($1, $2, $3)', [PERSON, mappingId, TENANT]);
    await sql('UPDATE mailbox_mapping SET source_secret_ref = $2 WHERE id = $1', [mappingId, sealed({ refreshToken: 'theirs' })]);
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.error).toBe('connected_by_the_person');
    expect(res.body.message).toContain('Kim');
    expect(probed).toEqual([]);
    expect((await kept(id)).config).toEqual(k.config(SAVED));

    // On a migration that is nobody's, it was somebody: not Kim, whose own still waits.
    const { mailbox, id: second } = await inUse(k);
    await sql('UPDATE person_migration SET mapping_id = $1', [await migration('source', { mailbox })]);
    await sql(`UPDATE mailbox_mapping SET source_secret_ref = $2 WHERE source_mailbox_id = $1 AND id NOT IN (SELECT mapping_id FROM person_migration)`, [
      mailbox,
      sealed({ refreshToken: 'theirs' }),
    ]);
    const nobodys = await replace(second, k.values(TYPED));
    expect(nobodys.body.error).toBe('connected_by_the_person');
    expect(nobodys.body.message).toMatch(/^Somebody signed in to this account themselves/);
    expect(nobodys.body.messageNl).toMatch(/^Iemand heeft zich/);
  });

  it('and one that a person signs in to while the new sign-in is tested', async () => {
    signIns = { [NEW]: { address: TYPED } };
    const { id, mappingId } = await inUse(k);
    meanwhile = async () => void (await sql('UPDATE mailbox_mapping SET source_secret_ref = $2 WHERE id = $1', [mappingId, sealed({ refreshToken: 'theirs' })]));
    const res = await replace(id, k.values(TYPED));
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.error).toBe('connected_by_the_person');
    expect((await kept(id)).config).toEqual(k.config(SAVED));
    expect((await credsOf(id)).refreshToken).toBe(OLD);
  });

  it('the budget of tests', async () => {
    signIns = { [NEW]: { address: TYPED } };
    const { id } = await inUse(k);
    let last = await replace(id, k.values(SOMEBODY));
    for (let i = 0; i < 60 && last.status !== 429; i++) last = await replace(id, k.values(SOMEBODY));
    expect(last.status).toBe(429);
    expect((await replace(id, k.values(TYPED))).status).toBe(429);
    expect((await kept(id)).config).toEqual(k.config(SAVED));
  });
});

describe('what the list says an account is saved as', () => {
  const listed = async (id: string) =>
    ((await request(app).get('/api/connections')).body.connections as Array<{ id: string; savedAs?: Record<string, string> }>).find((c) => c.id === id)!;

  it.each(table([...SIGN_INS, ...LOGINS]))('%s: its address or login, and nothing secret', async (_name, k) => {
    const { id } = await account(k.side, k.kind, k.config(SAVED), k.creds(SAVED));
    const row = await listed(id);
    expect(row.savedAs).toEqual(
      k.kind === 'box' ? { userId: SAVED } : { username: SAVED, ...(k.kind === 'o365' ? { tenantId: 'contoso.example' } : {}) },
    );
    expect(JSON.stringify(row)).not.toContain(OLD);
    expect(JSON.stringify(row)).not.toContain(CLIENT.clientSecret);
  });

  it('and nothing for an account a person fills, or filled, through their link: nothing is replaced on it here', async () => {
    const waits = await account('source', 'google', { type: 'google', user: SAVED }, {});
    const theirs = await account('source', 'google', { type: 'google', user: SAVED }, {});
    await sql(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, 'Kim')`, [PERSON, TENANT]);
    for (const [on, granted] of [[waits, null], [theirs, sealed({ refreshToken: 'theirs' })]] as const) {
      const mappingId = await migration('source', on);
      await sql('INSERT INTO person_migration (person_id, mapping_id, tenant_id) VALUES ($1, $2, $3)', [PERSON, mappingId, TENANT]);
      await sql('UPDATE mailbox_mapping SET source_secret_ref = $2 WHERE id = $1', [mappingId, granted]);
    }
    expect(await listed(waits.id)).toMatchObject({ waitingFor: { name: 'Kim' } });
    expect(await listed(waits.id)).not.toHaveProperty('savedAs');
    expect(await listed(theirs.id)).toMatchObject({ connectedBy: { name: 'Kim' } });
    expect(await listed(theirs.id)).not.toHaveProperty('savedAs');
  });

  it('and not a tenant that is kept in the credentials: only the login leaves those', async () => {
    const { id } = await account('source', 'o365', { type: 'imap-oauth2', user: SAVED }, { username: SAVED, tenantId: 'contoso.example', ...CLIENT });
    const row = await listed(id);
    expect(row.savedAs).toEqual({ username: SAVED });
    expect(JSON.stringify(row)).not.toContain('contoso.example');
  });

  it('without a character nobody can see', async () => {
    const { id } = await account('source', 'google', { type: 'google', user: 'an\u200ba@example.org' }, { ...CLIENT, refreshToken: OLD });
    expect((await listed(id)).savedAs).toEqual({ username: SAVED });
  });
});
