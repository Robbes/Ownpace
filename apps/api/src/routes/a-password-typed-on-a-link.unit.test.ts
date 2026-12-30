// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PASSWORD TYPED ON A LINK (workplan 0174 §5.3 to §5.7, §7, T3).
 *
 * The owner, 2026-11-25: *"I want all sources/targets that supports granting
 * to be able to use the others-grant-page."* Anna types her own iCloud
 * app-specific password and her own Soverin password on her link; nobody
 * else ever holds them. Each step of `PUT /api/grant/:link/password`:
 *
 *  - the body: JSON only, 4 KiB, exactly the card's fields, nothing echoed;
 *  - five refused logins lock the card on this link, and the sixth is never
 *    tested; two tabs racing at four get one login between them;
 *  - `unreachable` and `face_missing` count nothing (D4);
 *  - a source's password lands on each of its migrations, merged, and a
 *    destination's on the connection with `person_granted_connection`;
 *  - a replay tests nothing; a revoke during the test stores nothing;
 *  - a server named by a number is never tried; a destination another
 *    person granted is refused;
 *  - the link is spent once every card is connected;
 *  - what a member asked for again on a link leaves its list with the password
 *    (2026-12-30), as it does with a sign-in: the one link then asks nothing
 *    more for it, and a grant link that asks two accounts again is spent after
 *    the second and not after the first.
 *
 * The servers are recorded: the probe and the qualification are replaced
 * with functions that answer as a server would and count the logins. PGlite
 * as `app_user`, both chains.
 */

process.env.SECRET_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.GRANT_PASSWORD_TESTS_PER_HOUR = '1000';

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { expiryFromDays, issueMappingLink, pgliteDriver, runMigrations, withTenant } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { SecretStore } from '@openmig/core/secret-store';
import type { ProbeResult } from '@openmig/orchestration/probe-connection';
import type { AccountQualification } from '@openmig/orchestration/account-qualification';
import { annasRows, mintFor, query, resetAnna, setUpAnna } from '../__tests__/password-link-fixture.ts';

const R = annasRows('01740003');
const ANNAS_ICLOUD = 'placeholder-app-specific-password';
const ANNAS_SOVERIN = 'placeholder-soverin-password';

let driver: LedgerDriver;

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  return { ...actual, getDbPool: () => driver };
});

/** What the recorded servers answer, and every login they saw. */
const server = {
  logins: [] as Array<{ role: string; kind: string; config: Record<string, unknown>; creds: Record<string, string> }>,
  answer: (_creds: Record<string, string>): ProbeResult | Promise<ProbeResult> => ({
    ok: true,
    detail: 'Connected.',
    outcome: { code: 'connected', count: 1, unit: 'calendar' },
  }),
  qualification: undefined as AccountQualification | undefined,
};

vi.mock('@openmig/orchestration/probe-connection', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/orchestration/probe-connection')>();
  return {
    ...actual,
    probeSourceConnection: async (kind: string, config: Record<string, unknown>, creds: Record<string, string>) => {
      server.logins.push({ role: 'source', kind, config, creds });
      return server.answer(creds);
    },
    probeTargetConnection: async (kind: string, config: Record<string, unknown>, creds: Record<string, string>) => {
      server.logins.push({ role: 'target', kind, config, creds });
      return server.answer(creds);
    },
  };
});
vi.mock('@openmig/orchestration/account-qualification', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/orchestration/account-qualification')>();
  return { ...actual, qualifyAccount: async () => server.qualification };
});
// D3's MX lookup is not this file's: no resolver is asked from a unit test.
vi.mock('@openmig/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/core')>();
  return { ...actual, verifyMX: async () => ({ resolverResults: {} }) };
});

const { default: grantRoutes } = await import('./grant.ts');
const { accountRef } = await import('./migrations/person-grant-subject.ts');
const { namesOf } = await import('./migrations/what-a-link-asks.ts');
const { ALREADY_CONNECTED, NOTHING_LEFT_TO_GRANT } = await import('./migrations/person-grant-ending.ts');

/**
 * What the route says where it answered a code alone until workplan 0182 T3:
 * a sentence of ours in English, for a program. The page words each itself.
 */
const SAID = {
  json_only: 'Send the password as JSON (application/json).',
  body_too_large: 'The body is larger than the 4 KiB this route reads.',
  refused_login: 'The server did not accept this password.',
  unreachable: 'The server could not be reached. This is not a problem with your password. Try again in a few minutes.',
  face_missing: 'Your password works, but the server gives no access to some of what this link copies.',
  card_locked: 'Too many tries on this link. Ask the person who sent you the link for a new one.',
} as const;
/** The body's own refusals (§5.3 step 2), by code. */
const BODY_CODES = ['body_not_an_object', 'unknown_key', 'ref_missing', 'values_missing', 'values_not_the_fields'];

const app = express();
app.use(express.json());
app.use('/api/grant', grantRoutes);

const q = (sql: string, params: unknown[] = []) => query(driver, sql, params);
const ICLOUD_REF = accountRef('source', 'apple', R.icloud, 'anna@icloud.com');
const SOVERIN_REF = accountRef('target', 'soverin', R.soverin, 'anna@soverin.net');

const REFUSED: ProbeResult = {
  ok: false,
  reason: 'The IMAP server refused: NO [AUTHENTICATIONFAILED] Invalid credentials',
  outcome: { code: 'providerRefused' },
  refusedLogin: true,
};
const UNREACHABLE: ProbeResult = { ok: false, reason: 'connect ECONNREFUSED', outcome: { code: 'unreachable' } };
const CONNECTED: ProbeResult = { ok: true, detail: 'Connected.', outcome: { code: 'connected', count: 1, unit: 'calendar' } };

const put = (token: string, body: unknown) => request(app).put(`/api/grant/${token}/password`).send(body as object);

beforeAll(async () => {
  process.env.WEB_URL = 'https://app.example';
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await setUpAnna(driver, R);
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  await resetAnna(driver, R);
  server.logins = [];
  server.answer = () => CONNECTED;
  server.qualification = undefined;
});

describe('the body (§5.3 step 2)', () => {
  it('takes JSON only, at most 4 KiB, exactly the card’s fields, and echoes nothing', async () => {
    const { token } = await mintFor(driver, R);
    const form = await request(app)
      .put(`/api/grant/${token}/password`)
      .type('form')
      .send(`ref=${ICLOUD_REF}&password=${ANNAS_ICLOUD}`);
    expect(form.status).toBe(415);
    // A code and a sentence of ours, in the one shape (workplan 0182 T3).
    expect(form.body).toEqual({ error: 'json_only', message: SAID.json_only });

    const big = await put(token, { ref: ICLOUD_REF, values: { password: 'x'.repeat(5000) } });
    expect(big.status).toBe(413);
    expect(big.body).toEqual({ error: 'body_too_large', message: SAID.body_too_large });

    for (const body of [
      { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD }, extra: 1 },
      { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD, username: 'someone@else.example' } },
      { ref: ICLOUD_REF, values: {} },
      { ref: ICLOUD_REF, values: { password: '' } },
      { ref: ICLOUD_REF, values: { password: 7 } },
      { values: { password: ANNAS_ICLOUD } },
    ]) {
      const res = await put(token, body);
      expect(res.status, JSON.stringify(Object.keys(body))).toBe(400);
      expect(JSON.stringify(res.body)).not.toContain(ANNAS_ICLOUD);
      expect(BODY_CODES).toContain(res.body.error);
      expect(Object.keys(res.body).sort()).toEqual(['error', 'message']);
      expect(res.body.message).toMatch(/^Send .+\.$/);
    }
    const unknown = await put(token, { ref: 'not-a-card-ref', values: { password: ANNAS_ICLOUD } });
    expect(unknown.status).toBe(409);
    // The route's one sentence for this code, as its store says it too.
    expect(unknown.body).toEqual({
      error: 'not_this_account',
      message: NOTHING_LEFT_TO_GRANT.en,
      messageNl: NOTHING_LEFT_TO_GRANT.nl,
    });
    // Nothing was tried for any of them.
    expect(server.logins).toHaveLength(0);
  });

  it('answers 404 for a link that is not a person’s grant link', async () => {
    const res = await put('p.not-a-link.at-all', { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD } });
    expect([401, 404]).toContain(res.status);
    // A migration's own link has no password page (§13): as if no door were
    // here, in the code and sentence of an address with nothing at it.
    const own = await withTenant(driver, R.tenant, (db) =>
      issueMappingLink(db, {
        tenantId: R.tenant,
        mappingId: R.icloudToSoverin,
        purpose: 'grant',
        createdBy: 'pat',
        expiresAt: expiryFromDays(7),
      }),
    );
    const theirs = await put(own.token, { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD } });
    expect(theirs.status).toBe(404);
    expect(theirs.body).toEqual({ error: 'route_not_found', message: 'There is nothing at this address.' });
    expect(server.logins).toHaveLength(0);
  });
});

describe('five tries, then locked (§5.5; D4, D5)', () => {
  it('counts five refused logins, locks the card, and never tests the sixth', async () => {
    const { token, id } = await mintFor(driver, R);
    server.answer = () => REFUSED;
    for (const left of [4, 3, 2, 1, 0]) {
      const res = await put(token, { ref: ICLOUD_REF, values: { password: 'placeholder-wrong' } });
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ error: 'refused_login', message: SAID.refused_login, tries: { left, locked: left === 0 } });
    }
    expect(server.logins).toHaveLength(5);

    const sixth = await put(token, { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD } });
    expect(sixth.status).toBe(423);
    // `card_locked`: a code is never its status's own name (423 Locked).
    expect(sixth.body).toEqual({ error: 'card_locked', message: SAID.card_locked });
    expect(server.logins).toHaveLength(5);

    const [row] = await q('SELECT refused, locked_at FROM person_link_try WHERE link_id = $1', [id]);
    expect(row!.refused).toBe(5);
    expect(row!.locked_at).not.toBeNull();
    // Each refusal, and the lock, in the audit log by category, ref and link.
    const audit = await q(
      `SELECT detail->>'refused' AS refused, detail->>'ref' AS ref FROM audit_log
        WHERE action = 'mapping.grant_refused' AND detail->>'personLinkId' = $1`,
      [id],
    );
    expect(audit.map((a) => a.refused).sort()).toEqual(['locked', ...Array(5).fill('refused_login')].sort());
    expect(audit.every((a) => a.ref === ICLOUD_REF)).toBe(true);

    // Its other card goes on; a new link starts at zero.
    server.answer = () => CONNECTED;
    expect((await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } })).status).toBe(200);
    const fresh = await mintFor(driver, R);
    expect((await put(fresh.token, { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD } })).status).toBe(200);
  });

  it('gives two tabs racing at four refusals one login between them', async () => {
    const { token, id } = await mintFor(driver, R);
    await q('INSERT INTO person_link_try (link_id, tenant_id, account_ref, refused) VALUES ($1,$2,$3,4)', [id, R.tenant, ICLOUD_REF]);
    server.answer = () => REFUSED;
    const [a, b] = await Promise.all([
      put(token, { ref: ICLOUD_REF, values: { password: 'placeholder-wrong-a' } }),
      put(token, { ref: ICLOUD_REF, values: { password: 'placeholder-wrong-b' } }),
    ]);
    expect([a.status, b.status].sort()).toEqual([422, 423]);
    expect(server.logins).toHaveLength(1);
  });

  it('counts nothing for an unreachable server or a refused face', async () => {
    const { token, id } = await mintFor(driver, R);
    server.answer = () => UNREACHABLE;
    const down = await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } });
    expect(down.status).toBe(422);
    expect(down.body).toEqual({ error: 'unreachable', message: SAID.unreachable, tries: { left: 5, locked: false } });

    // The login works, and the mail face says no: face_missing, no try.
    server.answer = () => CONNECTED;
    const no = { answer: 'no' as const, detail: 'The mail server refused this login.', reason: 'refused' as const };
    const unknown = { answer: 'unknown' as const, detail: 'Not asked.', reason: 'notAskable' as const };
    server.qualification = {
      domains: { mail: no, calendar: { answer: 'yes', detail: '1 calendar.' }, contact: unknown, file: unknown, task: unknown },
    } as AccountQualification;
    const face = await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } });
    expect(face.status).toBe(422);
    expect(face.body).toEqual({
      error: 'face_missing',
      message: SAID.face_missing,
      faces: ['email'],
      tries: { left: 5, locked: false },
    });

    const [row] = await q('SELECT refused, locked_at FROM person_link_try WHERE link_id = $1', [id]);
    expect([row!.refused, row!.locked_at]).toEqual([0, null]);
    // And nothing was stored for either.
    const [conn] = await q('SELECT secret_ref FROM connection WHERE id = $1', [R.soverin]);
    expect(conn!.secret_ref).toBeNull();
  });
});

describe('stored only when it works (§5.3 step 7, §4.3)', () => {
  it('puts a source’s password on each of its migrations, merged, and tests the merged account', async () => {
    const { token, id } = await mintFor(driver, R);
    // What a sign-in had left on the migration stays beside it.
    await q('UPDATE mailbox_mapping SET source_secret_ref = $2, grant_withdrawn_at = now() WHERE id = $1', [
      R.icloudToSoverin,
      JSON.stringify(SecretStore.encryptCredentials({ note: 'kept' }).encrypted),
    ]);
    const res = await put(token, { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD }, locale: 'nl' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ connected: true, faces: ['email', 'calendar'], linkSpent: false });
    expect(JSON.stringify(res.body)).not.toContain(ANNAS_ICLOUD);

    // The test saw the owner's account and Anna's password, and nothing else of hers.
    expect(server.logins).toHaveLength(1);
    expect(server.logins[0]).toMatchObject({ role: 'source', kind: 'apple', creds: { username: 'anna@icloud.com', password: ANNAS_ICLOUD } });

    const [m] = await q(
      'SELECT source_secret_ref, grant_withdrawn_at, source_grant_permission, source_granted_at FROM mailbox_mapping WHERE id = $1',
      [R.icloudToSoverin],
    );
    expect(SecretStore.decryptCredentials(m!.source_secret_ref as string)).toEqual({ note: 'kept', username: 'anna@icloud.com', password: ANNAS_ICLOUD });
    // When Anna gave it is kept with it, so their own page can thank them
    // while it is recent, and no permission: a password is recorded by no
    // provider (workplan 0189 T15; ledger 0080).
    expect(m!.source_granted_at).toBeInstanceOf(Date);
    expect(Date.now() - (m!.source_granted_at as Date).getTime()).toBeLessThan(60_000);
    expect(m!.source_grant_permission).toBeNull();
    // The withdrawal's hold stays while the destination has no way in (0174
    // §4.3, `withdrawal-hold.ts`): a pass now would fail at its first write.
    expect(m!.grant_withdrawn_at).not.toBeNull();
    // The owner's connection holds nothing of Anna's.
    const [c] = await q('SELECT secret_ref FROM connection WHERE id = $1', [R.icloud]);
    expect(c!.secret_ref).toBeNull();

    const granted = await q(
      `SELECT detail->>'mappingId' AS m, detail->>'via' AS via, detail->>'role' AS role FROM audit_log
        WHERE action = 'mapping.granted' AND detail->>'personLinkId' = $1`,
      [id],
    );
    expect(granted).toEqual([{ m: R.icloudToSoverin, via: 'password', role: 'source' }]);
    // A login that worked spends no try.
    const [t] = await q('SELECT refused FROM person_link_try WHERE link_id = $1', [id]);
    expect(t!.refused).toBe(0);

    // Her Soverin password next: both sides have a way in, and the hold is lifted.
    const soverin = await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } });
    expect(soverin.status).toBe(200);
    const [lifted] = await q('SELECT grant_withdrawn_at FROM mailbox_mapping WHERE id = $1', [R.icloudToSoverin]);
    expect(lifted!.grant_withdrawn_at, 'both sides have a way in: the hold is lifted').toBeNull();
  });

  it('puts a destination’s password on the connection, names Anna, and spends the link once both are connected', async () => {
    const { token, id } = await mintFor(driver, R);
    expect((await put(token, { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD } })).status).toBe(200);
    const res = await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ connected: true, linkSpent: true });
    expect(typeof res.body.progressUrl).toBe('string');
    expect(server.logins[1]).toMatchObject({ role: 'target', kind: 'soverin', creds: { username: 'anna@soverin.net', password: ANNAS_SOVERIN } });

    const [c] = await q('SELECT secret_ref FROM connection WHERE id = $1', [R.soverin]);
    expect(SecretStore.decryptCredentials(c!.secret_ref as string)).toEqual({ username: 'anna@soverin.net', password: ANNAS_SOVERIN });
    const [g] = await q('SELECT person_id, link_id FROM person_granted_connection WHERE connection_id = $1', [R.soverin]);
    expect(g).toEqual({ person_id: R.anna, link_id: id });
    const [l] = await q('SELECT used_at FROM person_link WHERE id = $1', [id]);
    expect(l!.used_at).not.toBeNull();

    // Spent: the one sentence, and no login.
    const after = await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } });
    expect(after.status).toBe(401);
    expect(server.logins).toHaveLength(2);
  });

  it('remembers what the test measured on the connection', async () => {
    const { token } = await mintFor(driver, R);
    const yes = { answer: 'yes' as const, detail: '3 folders.' };
    server.qualification = {
      domains: { mail: yes, calendar: yes, contact: yes, file: yes, task: yes },
    } as AccountQualification;
    expect((await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } })).status).toBe(200);
    const [c] = await q(`SELECT qualification->'domains'->'mail'->>'answer' AS mail FROM connection WHERE id = $1`, [R.soverin]);
    expect(c!.mail).toBe('yes');
  });
});

/**
 * A MEMBER ASKED AGAIN (managed migration 0036; workplan 0176 §8.4). The link
 * names what it asks for again, connected or not, until it is connected through
 * it. A typed password left it named (alpha.21 to alpha.55). A grant link hid
 * that, being spent on use. The one link is not, and asked for the password it
 * had just been given until its ask date, thirty days later: the nightly run met
 * it (2026-12-30).
 *
 * Both accounts here are of one migration, and each leaves by itself: also on a
 * link made before, which names that migration.
 */
describe.each([
  [
    'by the accounts’ names',
    [
      ...namesOf({ ref: ICLOUD_REF, role: 'source', way: 'password', provider: 'apple' }),
      ...namesOf({ ref: SOVERIN_REF, role: 'target', way: 'password', provider: 'soverin' }),
    ],
  ],
  ['by the migration, on a link made before', [R.icloudToSoverin]],
])('what a member asked for again leaves the link with the password, named %s', (_how, AGAIN) => {
  const askedBy = async (token: string) => {
    const page = await request(app).get(`/api/grant/${token}`);
    return (page.body.accounts as ReadonlyArray<{ ref: string; again: boolean }>).filter((a) => a.again).map((a) => a.ref);
  };
  /** Anna connected both accounts before, and a member asks for them again. */
  const bothConnected = async () => {
    const { token } = await mintFor(driver, R);
    expect((await put(token, { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD } })).status).toBe(200);
    expect((await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } })).status).toBe(200);
  };

  it('the one link asks no more for the account, and another password for it is not tried', async () => {
    await bothConnected();
    const { token, id } = await mintFor(driver, R, { one: true, asksAgain: AGAIN });
    expect((await askedBy(token)).sort()).toEqual([ICLOUD_REF, SOVERIN_REF].sort());

    // The destination first: the source of the same migration is asked for as before.
    expect((await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } })).status).toBe(200);
    expect(await askedBy(token)).toEqual([ICLOUD_REF]);
    server.logins = [];
    const replay = await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } });
    expect(replay.status).toBe(409);
    expect(replay.body.error).toBe('already_connected');
    expect(server.logins).toEqual([]);

    expect((await put(token, { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD } })).status).toBe(200);
    expect(await askedBy(token)).toEqual([]);
    // Nothing is left on its list, and its page lives on: it is never spent.
    const [row] = await q('SELECT asks_again, used_at FROM person_link WHERE id = $1', [id]);
    expect(row).toEqual({ asks_again: [], used_at: null });
  });

  it('a grant link sent before is spent once nothing it asks for again is left, and not sooner', async () => {
    await bothConnected();
    const { token, id } = await mintFor(driver, R, { asksAgain: AGAIN });
    const first = await put(token, { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD } });
    expect(first.body).toMatchObject({ connected: true, linkSpent: false });
    const second = await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } });
    expect(second.status, JSON.stringify(second.body)).toBe(200);
    expect(second.body).toMatchObject({ connected: true, linkSpent: true });
    const [l] = await q('SELECT used_at FROM person_link WHERE id = $1', [id]);
    expect(l!.used_at).not.toBeNull();
  });
});

describe('a login is tried, and kept, as it reads', () => {
  // A name copied from a page or an address book can carry a character no
  // screen shows. Its server refused it as a wrong password, and five of those
  // lock the card, with nothing on the page to correct.
  /** The destination as a kind and config of the case's own; the row is put back after it. */
  async function withDestination(kind: string, config: Record<string, unknown>, run: () => Promise<void>): Promise<void> {
    const [was] = await q('SELECT kind, config FROM connection WHERE id = $1', [R.soverin]);
    const set = (k: unknown, c: unknown) =>
      q('UPDATE connection SET kind = $2, config = $3::jsonb WHERE id = $1', [R.soverin, k, JSON.stringify(c)]);
    await set(kind, config);
    try {
      await run();
    } finally {
      await set(was!.kind, was!.config);
    }
  }
  const destinationCard = async (token: string) => {
    const page = await request(app).get(`/api/grant/${token}`);
    return (page.body.accounts as Array<{ ref: string; role: string; fields: Array<{ key: string; who: string }> }>).find(
      (a) => a.role === 'target',
    )!;
  };
  const keptLogin = async () => {
    const [row] = await q('SELECT secret_ref FROM connection WHERE id = $1', [R.soverin]);
    return SecretStore.decryptCredentials(row!.secret_ref as string);
  };

  it('typed by the person: Infomaniak’s sync user, whose password is kept as it came', async () => {
    await withDestination('infomaniak', { host: 'sync.infomaniak.com', port: 443 }, async () => {
      const { token } = await mintFor(driver, R);
      const card = await destinationCard(token);
      expect(card.fields.filter((f) => f.who === 'person').map((f) => f.key)).toEqual(['username', 'password']);

      const password = 'placeholder\u200b-as-it-came ';
      const res = await put(token, { ref: card.ref, values: { username: '\u200bAB12345\u2060 ', password } });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(server.logins[0]!.creds).toMatchObject({ username: 'AB12345', password });
      expect(await keptLogin()).toMatchObject({ username: 'AB12345', password });

      // And nothing but such characters is a field left empty: no login is tried.
      const none = await put(token, { ref: card.ref, values: { username: '\u200b', password } });
      expect(none.body.error).toBe('values_not_the_fields');
      expect(server.logins).toHaveLength(1);
    });
  });

  it('saved for them by its address alone, before such a character was left out', async () => {
    await withDestination('caldav', { host: 'dav.example.org', port: 443, user: '\u202aanna@example.org\u202c' }, async () => {
      const { token } = await mintFor(driver, R);
      const card = await destinationCard(token);
      const res = await put(token, { ref: card.ref, values: { password: ANNAS_SOVERIN } });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(server.logins[0]!.creds).toMatchObject({ username: 'anna@example.org' });
      expect(await keptLogin()).toMatchObject({ username: 'anna@example.org' });
    });
  });
});

describe('replay, revocation and whose account (§7.2, §7.5, D1, D3)', () => {
  it('answers a replay already_connected and tries no login', async () => {
    await q('UPDATE connection SET secret_ref = NULL WHERE id = $1', [R.soverin]);
    const { token } = await mintFor(driver, R);
    expect((await put(token, { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD } })).status).toBe(200);
    const replay = await put(token, { ref: ICLOUD_REF, values: { password: ANNAS_ICLOUD } });
    expect(replay.status).toBe(409);
    expect(replay.body).toEqual({
      error: 'already_connected',
      message: ALREADY_CONNECTED.en,
      messageNl: ALREADY_CONNECTED.nl,
    });
    expect(server.logins).toHaveLength(1);
  });

  it('stores nothing when the link is revoked while the test runs', async () => {
    const { token, id } = await mintFor(driver, R);
    server.answer = async () => {
      await q('UPDATE person_link SET revoked_at = now() WHERE id = $1', [id]);
      return CONNECTED;
    };
    const res = await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('link_spent');
    expect(res.body.messageNl).toMatch(/^Deze link werkt niet meer\./);
    expect(res.body).not.toHaveProperty('reason');
    const [c] = await q('SELECT secret_ref FROM connection WHERE id = $1', [R.soverin]);
    expect(c!.secret_ref).toBeNull();
    expect(await q('SELECT 1 FROM person_granted_connection WHERE connection_id = $1', [R.soverin])).toHaveLength(0);
    expect(await q(`SELECT 1 FROM audit_log WHERE action = 'mapping.granted' AND detail->>'personLinkId' = $1`, [id])).toHaveLength(0);
  });

  it('refuses a destination another person connected, and stores nothing', async () => {
    const { token } = await mintFor(driver, R);
    // Bert connected it once; the owner then emptied its password.
    await q('INSERT INTO person_granted_connection (connection_id, tenant_id, person_id) VALUES ($1,$2,$3)', [R.soverin, R.tenant, R.bert]);
    const res = await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('another_person');
    const [c] = await q('SELECT secret_ref FROM connection WHERE id = $1', [R.soverin]);
    expect(c!.secret_ref).toBeNull();
  });

  it('never sends a password to a server named by a number', async () => {
    // A kind that publishes no server: Soverin's password goes only to its own
    // since workplan 0175 T1, whatever host the row names.
    await q(
      `UPDATE connection SET kind = 'caldav', config = jsonb_set(config, '{host}', '"192.0.2.10"') WHERE id = $1`,
      [R.soverin],
    );
    try {
      const { token } = await mintFor(driver, R);
      const res = await put(token, {
        ref: accountRef('target', 'caldav', R.soverin, 'anna@soverin.net'),
        values: { password: ANNAS_SOVERIN },
      });
      expect(res.status).toBe(409);
      expect(res.body.error).toBe('server_not_a_name');
      expect(res.body.messageNl).toEqual(expect.any(String));
      expect(server.logins).toHaveLength(0);
    } finally {
      await q(
        `UPDATE connection SET kind = 'soverin', config = jsonb_set(config, '{host}', '"caldav.soverin.net"') WHERE id = $1`,
        [R.soverin],
      );
    }
  });

  it('sends a Soverin password to Soverin’s own server even when the row names a number', async () => {
    await q(`UPDATE connection SET config = jsonb_set(config, '{host}', '"192.0.2.10"') WHERE id = $1`, [R.soverin]);
    try {
      const { token } = await mintFor(driver, R);
      const res = await put(token, { ref: SOVERIN_REF, values: { password: ANNAS_SOVERIN } });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(JSON.stringify(server.logins)).not.toContain('192.0.2.10');
    } finally {
      await q(`UPDATE connection SET config = jsonb_set(config, '{host}', '"caldav.soverin.net"') WHERE id = $1`, [R.soverin]);
    }
  });
});
