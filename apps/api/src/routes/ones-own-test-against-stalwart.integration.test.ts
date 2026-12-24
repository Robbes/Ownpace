// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE'S OWN *TEST* OF AN ACCOUNT WHOSE PASSWORD THE SERVER REFUSES, against
 * Stalwart (workplan 0174, 2026-12-23).
 *
 * *Test* on a saved account answered a mistyped password with what the server
 * had sent: a status code, or a mail server's line. It says first now that the
 * server did not accept the sign-in details, and marks the answer
 * (`refusedLogin`), so that a password to type again does not read as a server
 * that is away. The unit tests (`a-probe-that-does-not-read-aloud`) hold that
 * to recorded answers. This holds it to a server that refuses, through the
 * route the screen presses, `POST /api/connections/:id/test`, with the row and
 * its encrypted credentials as the create door stores them, read as `app_user`:
 * an IMAP account as a source and a JMAP account as a destination, each with a
 * wrong password (the plain sentence, then what the server answered, the mark,
 * and the account no longer shown as connected) and with the right one (none
 * of it).
 *
 * AND WHAT THE ACCOUNT HAS, beside the answer (2026-12-24). The harness's
 * Stalwart signs its own certificate, and the IMAP row says so (`tlsVerify`).
 * The Test read that and the measure beside it did not, so mail was never
 * measured here, whichever password was typed. Both read it now: the refused
 * password is refused on the data type too, and the right one finds mail.
 *
 * AND THE TLS VERSION OF A TEST THAT CONNECTS (workplan 0185 T2, ADR-0037
 * decision 5). The IMAP account's server is reached over IMAPS, so its answer
 * names the version the two agreed on, 1.2 or 1.3. The JMAP one is reached over
 * plain http here, and its answer says that there was none. (A refused password
 * is not looked at: the mail client hands over its socket once it is signed in.)
 *
 * NOT AGAINST NEXTCLOUD: a Test asks a Nextcloud account about every data type,
 * so one wrong password is several refused logins, and Nextcloud's brute-force
 * guard slows the logins that come after from the same address, which are every
 * later suite's. `a-grant-link-against-nextcloud` spends two there, on the
 * link's test, which makes one for each password typed.
 *
 * The passwords are the harness's own placeholders. Without Stalwart this says
 * NOT RUN and runs nothing.
 *
 * UUID family: `01740000-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

process.env.JWT_SECRET ??= 'test-secret-for-ones-own-test';
process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { SecretStore } from '@openmig/core/secret-store';
import { REFUSED_LOGIN } from '@openmig/shared';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}
const asAppUser = new URL(PG_CONNECTION_STRING);
asAppUser.username = 'app_user';
asAppUser.password = 'app_password';
process.env.APP_DATABASE_URL = asAppUser.toString();

const IMAP_HOST = process.env.STALWART_IMAP_HOST;
const IMAP_PORT = Number.parseInt(process.env.STALWART_IMAP_PORT ?? '993', 10);
const JMAP_URL = process.env.STALWART_JMAP_URL;

if (!IMAP_HOST || !JMAP_URL) {
  console.warn(
    '[ones-own-test-against-stalwart] NOT RUN: no STALWART_IMAP_HOST / STALWART_JMAP_URL. Under ' +
      '`pnpm test:integration` the global setup provides both, so seeing this means the harness did not start Stalwart.',
  );
  describe.skip('one’s own Test against Stalwart — NOT VERIFIED against a real server', () => {
    it('was not run, so nothing below is known to hold', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '01740000-e29b-41d4-a716-4466554400';
  const TENANT = `${P}01`;
  const OWNER = `user-${TENANT}`;
  const WRONG = 'placeholder-wrong-password';

  interface Answer {
    readonly ok: boolean;
    readonly reason?: string;
    readonly refusedLogin?: true;
    readonly tls?: ReadonlyArray<{ readonly host: string; readonly version: string | null }>;
    readonly qualification?: {
      readonly domains: Readonly<Record<string, { readonly answer: string; readonly detail?: string; readonly detailNl?: string }>>;
    };
  }

  const ACCOUNTS = [
    {
      what: 'an IMAP account, as a source',
      id: `${P}11`,
      role: 'source',
      kind: 'imap',
      // The harness's IMAPS listener has a self-signed certificate: verification off, as its other suites set it.
      config: { type: 'imap-oauth2', host: IMAP_HOST, port: IMAP_PORT, user: 'source@dev.local', tlsVerify: false },
      username: 'source@dev.local',
      password: 'source_password',
      // The server's own refusal, in its words, after ours.
      refusal: { said: { kind: 'answered', protocol: 'imap', providerWords: expect.stringMatching(/^NO /) } },
      afterOurs: /The mail server answered: NO /,
      tls: { host: IMAP_HOST, version: expect.stringMatching(/^TLSv1\.[23]$/) },
    },
    {
      what: 'a JMAP account, as a destination',
      id: `${P}12`,
      role: 'target',
      kind: 'jmap',
      config: { baseUrl: JMAP_URL.replace(/\/+$/, '') },
      username: process.env.STALWART_JMAP_USERNAME ?? 'target@dev.local',
      password: process.env.STALWART_JMAP_PASSWORD ?? 'target_password',
      refusal: { outcome: { code: 'targetStatus', status: 401 } },
      afterOurs: /The JMAP session document at \S+ answered 401\./,
      tls: { host: new URL(JMAP_URL).hostname, version: null },
    },
  ] as const;

  describe('one’s own Test of an account at Stalwart', () => {
    const pool = new Pool({ connectionString: PG_CONNECTION_STRING });
    let test: (id: string) => Promise<Answer>;
    let resetProbeTestLimit: () => void;

    beforeAll(async () => {
      const app = (await import('../index.ts')).default;
      const { seedMembership } = await import('../__tests__/seed-membership.ts');
      ({ resetProbeTestLimit } = await import('../probe-limit.ts'));
      const token = jwt.sign({ sub: OWNER, tenantId: TENANT, role: 'owner', email: 'owner@example.invalid' }, process.env.JWT_SECRET!);
      test = async (id) => {
        const res = await supertest(app).post(`/api/connections/${id}/test`).set('Authorization', `Bearer ${token}`);
        expect(res.status, res.text).toBe(200);
        return res.body as Answer;
      };
      await pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await pool.query(`INSERT INTO tenant (id, name, status, settings) VALUES ($1, 'Their own Test', 'active', '{}')`, [TENANT]);
      await seedMembership(pool, TENANT, OWNER);
    }, 120_000);

    afterAll(async () => {
      await pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await pool.end();
    }, 60_000);

    beforeEach(() => resetProbeTestLimit());

    it.each(ACCOUNTS)('$what: a refused password is said in words, and the right one connects', async (account) => {
      const { id, role, kind, config, username, password, refusal, afterOurs, tls } = account;
      /** The account as the create door stores it, with the password typed. */
      const save = (typed: string) =>
        pool.query(
          `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, secret_ref, status)
           VALUES ($1, $2, $3, $4, $4, $5, $6, 'connected')
           ON CONFLICT (id) DO UPDATE SET secret_ref = EXCLUDED.secret_ref`,
          [id, TENANT, role, kind, JSON.stringify(config), JSON.stringify(SecretStore.encryptCredentials({ username, password: typed }).encrypted)],
        );
      const status = async () => (await pool.query<{ status: string }>('SELECT status FROM connection WHERE id = $1', [id])).rows[0]?.status;

      await save(WRONG);
      const refused = await test(id);
      expect(refused).toMatchObject({ ok: false, refusedLogin: true, ...refusal });
      expect(refused.reason?.startsWith(`${REFUSED_LOGIN.en} `), refused.reason).toBe(true);
      expect(refused.reason).toMatch(afterOurs);
      expect(JSON.stringify(refused)).not.toContain(WRONG);
      expect(await status()).toBe('error');

      await save(password);
      const right = await test(id);
      expect(right.ok, right.reason).toBe(true);
      expect(right.tls).toEqual([tls]);
      expect(right.refusedLogin).toBeUndefined();
      expect(JSON.stringify(right)).not.toContain(REFUSED_LOGIN.en);
      expect(await status()).toBe('connected');

      // And the data type beside it: refused as the Test was, and there once the password is right.
      expect(refused.qualification?.domains.mail).toMatchObject({
        answer: 'unknown',
        detail: expect.stringContaining('did not accept'),
        ...(kind === 'imap'
          ? { refusedLogin: true, said: { kind: 'answered', protocol: 'imap' } }
          : { detailNl: expect.stringContaining('accepteerde deze gebruikersnaam en dit wachtwoord niet') }),
      });
      expect(right.qualification?.domains.mail?.answer, JSON.stringify(right.qualification?.domains.mail)).toBe('yes');
    }, 120_000);
  });
}
