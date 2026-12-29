// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A NEW ORGANISATION'S MAILS ARE IN ITS FIRST PERSON'S LANGUAGE (2026-12-23).
 *
 * An organisation's mails go out in its own language, the Team page's
 * *Language*, and one that never chose reads as English. Every organisation
 * began without a choice, so somebody who asked in Dutch, and was let in with a
 * Dutch mail, then got an English mail when their first copy was done, and the
 * people they invited got an English invitation.
 *
 * What this holds, at each door that creates an organisation, over the real
 * routes on PGlite:
 *
 *  - a request granted from the queue: the language the request was made in;
 *  - a recommendation's code: the language of the door it was typed at, which
 *    is the language of the yes mail;
 *  - and only the language: how often the summary comes stays the default.
 *
 * And the statement docs/operator-runbook.md gives the operator for the
 * organisations from before, run as the page has it: it shows first and changes
 * nothing, it changes the Dutch ones that never chose, and it leaves every
 * other one alone.
 *
 * UUID family 20261223-…-4466554407xx.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { readTenantNotificationPrefs } from '@openmig/shared';

const LANGUAGES = ['en', 'nl'] as const;
const OPERATOR = 'operator-subject-20261223';
const GIVERS = '20261223-e29b-41d4-a716-446655440701';
const GIVER = 'giver-subject-20261223';

let driver: LedgerDriver;
let caller: { userId: string; tenantId?: string } | undefined;

/** Every message the transport was handed. */
const SENT: Array<{ to: readonly string[]; subject: string; body: string }> = [];
vi.mock('@openmig/connectors', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/connectors')>();
  return {
    ...actual,
    smtpTransport: () => async (message: { to: readonly string[]; subject: string; body: string }) => {
      SENT.push(message);
    },
  };
});

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  const stand = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!caller) return void res.status(401).json({ error: 'Unauthorized' });
    Object.assign(req, caller);
    next();
  };
  return { ...actual, authenticate: stand, authenticateSubject: stand, getDbPool: () => driver };
});

const { default: accessRoutes } = await import('./access-requests.ts');
const { default: giftRoutes } = await import('./gifts.ts');
const { mailInvitation, __forgetInvitationMailsForTests } = await import('./tenants/invitation-mail.ts');
const { getDbPool } = await import('../middleware/auth.ts');
const { __setChannelForTests } = await import('../access-notify.ts');

const app = express();
app.use(express.json());
app.use('/api/access-requests', accessRoutes);
app.use('/api/gifts', giftRoutes);

async function rows(sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sql, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

const settingsOf = async (tenantId: string): Promise<unknown> =>
  (await rows('SELECT settings FROM tenant WHERE id = $1', [tenantId]))[0]?.settings;

/** Ask for access in `locale` and grant it as the operator; answers the new organisation. */
async function askAndGrant(email: string, locale: 'en' | 'nl'): Promise<string> {
  caller = undefined;
  expect((await request(app).post('/api/access-requests').send({ email, locale })).status).toBe(201);
  const [row] = await rows("SELECT id FROM access_request WHERE state = 'open' AND email = $1", [email]);
  caller = { userId: OPERATOR };
  const granted = await request(app).post(`/api/access-requests/${row!.id as string}/grant`).send({});
  expect(granted.status, JSON.stringify(granted.body)).toBe(201);
  return granted.body.tenantId as string;
}

/** Make a code and use it at a door in `locale`; answers the new organisation. */
async function useACode(email: string, locale: 'en' | 'nl'): Promise<string> {
  caller = { userId: GIVER, tenantId: GIVERS };
  // The card is in the other language: the door's is the one that counts.
  const made = await request(app).post('/api/gifts').send({ locale: locale === 'nl' ? 'en' : 'nl' });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  caller = undefined;
  const used = await request(app)
    .post('/api/gifts/redeem')
    .send({ code: made.body.code as string, email, name: 'Cato', locale, google: false });
  expect(used.status, JSON.stringify(used.body)).toBe(201);
  const [row] = await rows('SELECT tenant_id FROM access_request WHERE email = $1', [email]);
  return row!.tenant_id as string;
}

const DOORS = [
  ['a request granted from the queue', askAndGrant],
  ['a recommendation’s code', useACode],
] as const;

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  // The access queue's anonymous door uses drizzle over the pool directly; the
  // shim `access-request-grant-alpha.unit.test.ts` uses, for the same reason.
  (driver as unknown as { query: unknown }).query = async (
    textOrConfig: string | { text: string; values?: unknown[] },
    maybeValues?: unknown[],
  ): Promise<unknown> => {
    const text = typeof textOrConfig === 'string' ? textOrConfig : textOrConfig.text;
    const values = maybeValues ?? (typeof textOrConfig === 'string' ? [] : (textOrConfig.values ?? []));
    const conn = await driver.acquire();
    try {
      return await conn.query(text, values);
    } finally {
      await conn.release();
    }
  };
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await rows(`INSERT INTO platform_operator (user_id, email) VALUES ($1, 'operator@example.org')`, [OPERATOR]);
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  caller = undefined;
  SENT.length = 0;
  __forgetInvitationMailsForTests();
  await rows('DELETE FROM gift');
  await rows('DELETE FROM access_request');
  await rows('DELETE FROM tenant_member');
  await rows('DELETE FROM tenant');
  await rows(`INSERT INTO tenant (id, name) VALUES ($1, 'De Vries')`, [GIVERS]);
  await rows(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES ($1, $2, 'anna@example.org', 'owner', 'active')`,
    [GIVERS, GIVER],
  );
  __setChannelForTests({
    notifier: { notify: async () => {} },
    locale: 'en',
    announcement: '',
    config: {
      enabled: true,
      smtp: { host: 'localhost', port: 587, secure: false, user: 'u', pass: 'p' },
      settings: { from: 'ownpace@example.org', to: ['ops@example.org'] },
    },
  } as unknown as Parameters<typeof __setChannelForTests>[0]);
  vi.stubEnv('WEB_URL', 'https://app.example.org');
  vi.stubEnv('LEGAL_SITE_URL', 'https://www.example.org');
});

afterEach(() => {
  __setChannelForTests(null);
  vi.unstubAllEnvs();
});

describe.each(DOORS)('an organisation made by %s', (_door, letIn) => {
  it.each(LANGUAGES)('has its mails in its person’s language, and chose nothing else, in %s', async (locale) => {
    const tenantId = await letIn(`cato-${locale}@example.org`, locale);
    // The language alone. A digest written here would be one nobody chose, and
    // it would hold today's default against a later one.
    expect(await settingsOf(tenantId)).toEqual({ notifications: { locale } });
    expect(readTenantNotificationPrefs(await settingsOf(tenantId))).toEqual({ digest: 'weekly', locale });
  });

  it('so the people it invites are written to in that language', async () => {
    const tenantId = await letIn('cato@example.org', 'nl');
    SENT.length = 0;
    const said = await mailInvitation(
      getDbPool(),
      tenantId,
      { memberId: '20261223-e29b-41d4-a716-446655440799', email: 'daan@example.org' },
      'cato@example.org',
    );
    expect(said).toBe('sent');
    // In Dutch, naming who invites (workplan 0189 T22). The organisation's name follows where a mail may
    // carry it: one that nobody named is called after an address, which a mail to anybody leaves out.
    expect(SENT).toHaveLength(1);
    expect(SENT[0]!.subject).toMatch(/^Ownpace — cato@example\.org nodigt u uit( bij Cato)?$/);
  });
});

describe('the operator’s statement for the organisations from before (docs/operator-runbook.md)', () => {
  const RUNBOOK = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../../../docs/operator-runbook.md'),
    'utf8',
  );
  const at = RUNBOOK.indexOf('\n## The language of an organisation from before 2026-12-23');
  const section = RUNBOOK.slice(at, RUNBOOK.indexOf('\n## ', at + 1));
  /** The statements between the page's `<<'SQL'` and `SQL`, one by one. */
  const statements = (/<<'SQL'\n([\s\S]*?)\nSQL\n/.exec(section)?.[1] ?? '')
    .split(/;\n|;$/)
    .map((statement) => statement.trim())
    .filter(Boolean);

  const id = (n: number): string => `20261223-e29b-41d4-a716-4466554407${n}`;
  const BEFORE: ReadonlyArray<[number, string, 'en' | 'nl' | null, unknown, unknown]> = [
    // number, what it is, the language asked in, its settings, and after
    [10, 'asked in Dutch, chose nothing', 'nl', {}, { notifications: { locale: 'nl' } }],
    [
      11,
      'asked in Dutch, chose nothing, and holds something else',
      'nl',
      { theme: 'kept', notifications: { digest: 'daily' } },
      { theme: 'kept', notifications: { digest: 'daily', locale: 'nl' } },
    ],
    [12, 'asked in Dutch, and its owner chose English', 'nl', { notifications: { digest: 'weekly', locale: 'en' } }, null],
    [13, 'asked in Dutch, and its owner chose Dutch', 'nl', { notifications: { digest: 'off', locale: 'nl' } }, null],
    [14, 'asked in English', 'en', {}, null],
    [15, 'never asked: made by hand', null, {}, null],
  ];

  beforeEach(async () => {
    for (const [n, name, locale, settings] of BEFORE) {
      await rows('INSERT INTO tenant (id, name, settings) VALUES ($1, $2, $3)', [id(n), name, JSON.stringify(settings)]);
      if (!locale) continue;
      await rows(
        `INSERT INTO access_request (email, locale, state, tenant_id, decided_by, decided_at)
         VALUES ($1, $2, 'granted', $3, $4, now())`,
        [`asked-${n}@example.org`, locale, id(n), OPERATOR],
      );
    }
  });

  /** Runs what the page has, with the ending given; answers the rows it showed. */
  async function run(ending: 'ROLLBACK' | 'COMMIT'): Promise<Array<Record<string, unknown>>> {
    const conn = await driver.acquire();
    try {
      let shown: Array<Record<string, unknown>> = [];
      for (const statement of statements) {
        const answer = await conn.query(statement === 'ROLLBACK' ? ending : statement, []);
        if (/^UPDATE/.test(statement)) shown = answer.rows as Array<Record<string, unknown>>;
      }
      return shown;
    } finally {
      await conn.release();
    }
  }
  const all = async () => rows('SELECT id, settings FROM tenant ORDER BY id');

  it('is on the page, in one transaction that is undone as it stands', () => {
    expect(statements.map((statement) => statement.split(/\s/)[0])).toEqual(['BEGIN', 'UPDATE', 'ROLLBACK']);
  });

  it('shows the Dutch ones that never chose, and changes nothing', async () => {
    const before = await all();
    const shown = await run('ROLLBACK');
    expect(shown.map((row) => row.name).sort()).toEqual([
      'asked in Dutch, chose nothing',
      'asked in Dutch, chose nothing, and holds something else',
    ]);
    expect(await all()).toEqual(before);
  });

  it('with COMMIT changes those, keeps what else they hold, and leaves every other one alone', async () => {
    await run('COMMIT');
    for (const [n, name, , settings, after] of BEFORE) {
      expect(await settingsOf(id(n)), name).toEqual(after ?? settings);
    }
    expect(await run('COMMIT'), 'a second run finds nothing left to change').toEqual([]);
  });
});
