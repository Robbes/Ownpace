// Copyright 2027 The Ownpace authors (Apache-2.0)

/**
 * A SETTING THAT CANNOT BE READ IS THE SENDER'S, AND NO FAULT OF OURS (workplan
 * 0178 T7, 2027-01-02).
 *
 * An account's settings are read by the parsers that the appliance's mapping
 * file goes through, and those throw on what they cannot read. The door that
 * makes a migration asks its schema first. The test of an account and the door
 * that saves one did not, for all but one of them, and answered *Something went
 * wrong on our side* with a reference: for an export format that there is not,
 * for an export that did not say whose it is, and for a kind of account that
 * goes by a name every object answers to.
 *
 * Held here: each of these is a 400 with the sentence that the create door has
 * for it, nothing is probed, and nothing is stored.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

// An open organisation; a closed one is `an-organisation-closed-at-every-door.unit.test.ts`'s subject.
vi.mock('../closed-organisation.ts', () => ({ refusedAsClosed: async () => false, closedOrganisation: async () => null }));
vi.mock('../middleware/auth.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../middleware/auth.ts')>()),
  authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    Object.assign(req, { tenantId: 'a-tenant', userId: 'a-user', userRole: 'owner' });
    next();
  },
  withTenantDb: vi.fn(async () => [{ id: '0178a704-e29b-41d4-a716-446655440001' }]),
  getDbPool: () => ({}),
}));
vi.mock('@openmig/orchestration/probe-connection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/probe-connection')>()),
  probeSourceConnection: vi.fn(async () => ({ ok: false, reason: 'probe stubbed' })),
  probeTargetConnection: vi.fn(async () => ({ ok: false, reason: 'probe stubbed' })),
}));
vi.mock('@openmig/orchestration/account-qualification', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/account-qualification')>()),
  qualifyAccount: vi.fn(async () => undefined),
}));

const auth = await import('../middleware/auth.ts');
const probe = await import('@openmig/orchestration/probe-connection');
const { default: connectionRoutes } = await import('./connections.ts');
const { default: migrationRoutes } = await import('./migrations/index.ts');

const app = express();
app.use(express.json());
app.use('/api/connections', connectionRoutes);
app.use('/api/migrations', migrationRoutes);

const GOOGLE = { username: 'jan@example.test', clientId: 'a-client', clientSecret: 'a-secret', refreshToken: 'a-token' };
const TARGET = { username: 'jan@example.test', password: 'typed', host: 'cloud.example.test', port: 443 };
type Body = { error: string; message: string };

/** A kind, the settings that were typed for it, and what every door says of them. */
const WRONG: ReadonlyArray<readonly [string, Record<string, unknown>, RegExp]> = [
  ['google-drive', { ...GOOGLE, nativeFilePolicy: 'word' }, /source\.nativeFilePolicy: unsupported "word" \(expected "refuse", "export-odf"/],
  ['google', { ...GOOGLE, nativeFilePolicy: 'word' }, /source\.nativeFilePolicy: unsupported "word"/],
  ['google-drive', { ...GOOGLE, nativeFilePolicies: { drawing: 'word' } }, /source\.nativeFilePolicies\.drawing: unsupported "word"/],
  ['dropbox', { ...GOOGLE, nativeFilePolicies: { paper: 'word' } }, /source\.nativeFilePolicies\.paper: unsupported "word"/],
];

const test = (sourceType: string, sourceConfig: object) =>
  request(app).post('/api/migrations/test-connection').send({ side: 'source', sourceType, sourceConfig });
const add = (type: string, values: object, role = 'source') =>
  request(app).post('/api/connections').send({ role, type, displayName: 'Een account', values });
const create = (sourceType: string, sourceConfig: object) =>
  request(app).post('/api/migrations').send({ name: 'Jan', sourceType, targetType: 'webdav', sourceConfig, targetConfig: TARGET, syncConfig: { domains: ['file'] } });

function nothingCameOfIt() {
  expect(vi.mocked(probe.probeSourceConnection)).not.toHaveBeenCalled();
  expect(vi.mocked(probe.probeTargetConnection)).not.toHaveBeenCalled();
  expect(vi.mocked(auth.withTenantDb)).not.toHaveBeenCalled();
}

beforeEach(() => vi.clearAllMocks());

describe('a setting that cannot be read', () => {
  it.each(WRONG)('of a %s account with %o is refused at the test of it, as where a migration is made', async (kind, settings, said) => {
    const [tested, made] = [await test(kind, settings), await create(kind, settings)];
    for (const res of [tested, made]) {
      expect(res.status, JSON.stringify(res.body)).toBe(400);
      expect(res.body).toMatchObject({ error: 'invalid_body', message: expect.stringMatching(said) });
    }
    nothingCameOfIt();
  });

  it('of another provider is refused at the test of it', async () => {
    // Where a migration is made, this one is refused as the migration is written: `invalid_connection`, with the same sentence.
    const { status, body } = (await test('google-drive', { ...GOOGLE, nativeFilePolicies: { paper: 'markdown' } })) as { status: number; body: Body };
    expect([status, body.error]).toEqual([400, 'invalid_body']);
    expect(body.message).toMatch(/source\.nativeFilePolicies: unknown kind "paper"/);
    nothingCameOfIt();
  });

  it('is refused where an account is saved, and nothing is saved', async () => {
    // A form sends texts, so the format for all four kinds is the one that can be wrong here.
    for (const [kind, settings, said] of WRONG.filter(([, s]) => 'nativeFilePolicy' in s)) {
      const res = await add(kind, settings);
      expect(res.status, JSON.stringify(res.body)).toBe(400);
      expect(res.body).toMatchObject({ error: 'invalid_values', message: expect.stringMatching(said) });
    }
    nothingCameOfIt();
  });

  it('of an export is refused at the test of it: whose it is, where it is, and one that nobody reads', async () => {
    const wrong: Array<[object, RegExp]> = [
      [{}, /source\.provider: expected a non-empty string/],
      [{ provider: 'google-takeout' }, /source\.path: expected a non-empty string/],
      [{ provider: 'nobody', path: 'exports/a' }, /source\.provider: expected one of google-takeout, apple-privacy/],
    ];
    for (const [settings, said] of wrong) {
      const { status, body } = (await test('archive', { username: '', where: 'target', ...settings })) as { status: number; body: Body };
      expect([status, body.error], JSON.stringify(body)).toEqual([400, 'invalid_body']);
      expect(body.message).toMatch(said);
    }
    nothingCameOfIt();
  });

  it('of an IMAP account is refused when there is no server to sign in to, in the words of the create door', async () => {
    const login = { username: 'jan@example.test', password: 'typed' };
    for (const [server, lacks] of [[{}, 'host and port'], [{ host: 'imap.example.test' }, 'port'], [{ port: 993 }, 'host']] as const) {
      const message = `An 'imap' source connects to a server: sourceConfig is missing ${lacks}.`;
      for (const res of [await test('imap', { ...login, ...server }), await create('imap', { ...login, ...server })]) {
        expect(res.status).toBe(400);
        expect((res.body as Body).message).toContain(message);
      }
    }
    nothingCameOfIt();
  });

  it('goes through where it can be read: the probe is asked', async () => {
    // THE CONTROL, without which a door that refused everything would pass.
    expect((await test('google-drive', { ...GOOGLE, nativeFilePolicy: 'export-odf' })).body).toMatchObject({ reason: 'probe stubbed' });
    expect((await test('imap', { username: 'jan@example.test', password: 'typed', host: 'imap.example.test', port: 993 })).body).toMatchObject({ reason: 'probe stubbed' });
    expect((await add('google-drive', { ...GOOGLE, nativeFilePolicy: 'export-odf' })).status).toBe(201);
    expect(vi.mocked(probe.probeSourceConnection)).toHaveBeenCalledTimes(3);
  });
});

describe('a kind of account that there is not', () => {
  it('is refused by its name, also where every object answers to that name', async () => {
    for (const role of ['source', 'target']) {
      for (const kind of ['nobody', '__proto__', 'constructor', 'toString']) {
        const res = await add(kind, { username: 'jan@example.test' }, role);
        expect([res.status, res.body], kind).toEqual([400, { error: 'unknown_type', message: `'${kind}' is not a ${role} this product connects to.` }]);
      }
    }
    nothingCameOfIt();
  });
});

describe('the sentence of a refusal', () => {
  it('says the field once', async () => {
    const res = await add('archive', { provider: 'google-takeout', path: 'exports/a', where: 'nowhere', parts: 'x' });
    expect(res.body).toMatchObject({ error: 'invalid_values', fields: ['where', 'parts'] });
    expect((res.body as Body).message).toMatch(/^where: expected "disk" or "target" .* parts: expected a whole number from 1/);
  });
});
