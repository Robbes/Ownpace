// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CLOSURE THE SCREEN CAN READ (workplan 0144 T8): what the app reads back
 * after an owner closed their organisation, and what the operator is told,
 * against a real database.
 *
 * The close itself was there since workplan 0085, and only a program could
 * press it. Two things came with its screen:
 *
 *  - `GET /api/tenants/:tenantId/closure`. The close answered its days and its
 *    sentences once, to whoever pressed it; a reload lost them, and no other
 *    member ever saw them. This reads them back, and they are the close's own:
 *    the days it recorded, never days reckoned again.
 *  - A mail to the operator. Two steps of the erasure are taken by hand, and
 *    the operator knew of every close because they made it. The purge deletes
 *    the rows that say whose accounts they were, so the mail carries the
 *    subjects, and no name, no address and no organisation's name.
 *
 * And since workplan 0189 T22 a mail to the organisation's own owners and
 * admins, in its language. What it says word for word is
 * `your-organisation-is-closed.unit.test.ts` in `@openmig/shared`.
 *
 * PGlite as `app_user`, both migration chains, the real routes with only
 * `authenticate` stubbed, and the relay replaced by a list of what it was
 * handed. UUID family 0c105e00-…, unused elsewhere in the repo.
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
import { log } from '@openmig/shared';
import { specChecker } from '../../__tests__/doors-that-start-work.ts';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');

const CHECKER = specChecker(join(REPO, 'apps', 'api', 'docs', 'openapi.yaml'));

const TENANT = '0c105e00-e29b-41d4-a716-446655440001';
const NEIGHBOUR = '0c105e00-e29b-41d4-a716-446655440002';
const CONN = '0c105e00-e29b-41d4-a716-446655440011';
const NAME = 'Familie De Boer';
const owner = { tenantId: TENANT, userId: 'sub-owner-0144', userRole: 'owner', userEmail: 'eva@example.test' };
const as = (userRole: string) => ({ tenantId: TENANT, userId: `sub-${userRole}-0144`, userRole });

let driver: LedgerDriver;
let caller: { tenantId?: string; userId?: string; userRole?: string; userEmail?: string } = {};

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (!caller.tenantId) return void res.status(401).json({ error: 'Unauthorized' });
      Object.assign(req, caller);
      next();
    },
    getDbPool: () => driver,
  };
});

vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (__testing__/a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('../../__testing__/a-queue-stand-in.ts')).aQueueStandIn(
    await importOriginal(),
    () => {
      throw new Error('nothing here enqueues');
    },
    () => {},
  ),
);

/** Every mail the relay was handed; it refuses a channel with no host. The operator's apart from the organisation's. */
interface Mail {
  readonly to: readonly string[];
  readonly subject: string;
  readonly body: string;
}
const relayed: Mail[] = [];
const isTheOperators = (mail: Mail) => mail.to.includes('ops@example.test');
vi.mock('@openmig/connectors', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/connectors')>();
  return {
    ...actual,
    smtpTransport:
      (smtp: { host?: string } | null) => async (mail: Mail) => {
        if (!smtp?.host) throw new Error('no SMTP host');
        relayed.push(mail);
      },
  };
});

const { default: tenantRoutes } = await import('./index.ts');
const { __setChannelForTests } = await import('../../access-notify.ts');
const { __forgetClosureMailsForTests, CLOSURE_MAILS_PER_DAY } = await import('./closure-mail.ts');

const app = express();
app.use(express.json());
app.use('/api/tenants', tenantRoutes);

/** Read and write as the owner of the database, past row security. */
async function rows(sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sql, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

/** The mail channel, as `notifierFromEnv` answers it, on or off or with no host behind it. */
const channel = (config: Record<string, unknown> = {}) =>
  __setChannelForTests({
    notifier: { notify: async () => {} },
    locale: 'en',
    announcement: '',
    config: {
      enabled: true,
      smtp: { host: 'localhost', port: 587, secure: false, user: 'u', pass: 'p' },
      settings: { from: 'ownpace@example.test', to: ['ops@example.test'], locale: 'nl' },
      ...config,
    },
  } as unknown as Parameters<typeof __setChannelForTests>[0]);

const close = (windowDays: unknown, tenantId = TENANT) =>
  request(app).post(`/api/tenants/${tenantId}/close`).send({ windowDays });
const reopen = () => request(app).post(`/api/tenants/${TENANT}/reopen`).send({});
const closure = (tenantId = TENANT) => request(app).get(`/api/tenants/${tenantId}/closure`);

/** Both mails go out after the answer, so a case waits for them. */
const operators = () => relayed.filter(isTheOperators);
const theirs = () => relayed.filter((mail) => !isTheOperators(mail));
const oneMail = () => vi.waitFor(() => expect(operators()).toHaveLength(1)).then(() => operators()[0]!);
const oneOfTheirs = () => vi.waitFor(() => expect(theirs()).toHaveLength(1)).then(() => theirs()[0]!);

/** The statement the runbook has the operator run by hand, for a close that mailed nobody. */
function theRunbooksStatement(): string {
  const runbook = readFileSync(join(REPO, 'docs', 'operator-runbook.md'), 'utf8');
  const from = runbook.indexOf('**Their sign-in accounts.**');
  const statement = /<<'SQL'\n([\s\S]*?)\nSQL\n/.exec(runbook.slice(from))?.[1];
  if (from < 0 || !statement) throw new Error("the runbook's Tenant offboarding gives no statement for their sign-in accounts");
  return statement.replaceAll('<tenant-id>', TENANT);
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await rows('INSERT INTO tenant (id, name) VALUES ($1, $2), ($3, $4)', [TENANT, NAME, NEIGHBOUR, 'De buren']);
  await rows(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
     VALUES ($1, $2, 'source', 'imap', 'Old mail', '{}'::jsonb, 'connected', 'ref')`,
    [CONN, TENANT],
  );
  // Both migration chains in an in-memory Postgres, as its neighbours have it.
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  caller = owner;
  relayed.length = 0;
  __forgetClosureMailsForTests();
  channel();
  await rows('DELETE FROM tenant_closure WHERE tenant_id = $1', [TENANT]);
  await rows('DELETE FROM erasure_record');
  await rows('DELETE FROM audit_log WHERE tenant_id = $1', [TENANT]);
  await rows('DELETE FROM tenant_member WHERE tenant_id = $1', [TENANT]);
  await rows("UPDATE tenant SET status = 'active' WHERE id = $1", [TENANT]);
  // Two who signed in, one invited who never did, and one who was removed.
  await rows(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, joined_at)
     VALUES ($1, 'sub-owner-0144', 'eva@example.test', 'owner', 'active', now()),
            ($1, 'sub-admin-0144', 'jan@example.test', 'admin', 'active', now()),
            ($1, 'pending:0144', 'anna@example.test', 'admin', 'invited', NULL)`,
    [TENANT],
  );
  await rows(
    `INSERT INTO audit_log (tenant_id, actor, action, detail)
     VALUES ($1, 'sub-owner-0144', 'member.removed', '{"userId":"sub-former-0144","role":"admin"}'::jsonb)`,
    [TENANT],
  );
});

afterEach(() => {
  __setChannelForTests(null);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('what the app reads back after a close', () => {
  it('an open organisation is not closed, and that is all it answers', async () => {
    const res = await closure();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ closed: false });
  });

  it('a closed one answers what its close answered, to every member', async () => {
    const pressed = await close(30);
    expect(pressed.status).toBe(200);
    const { status, passesStopped, standingGrants, ...said } = pressed.body as Record<string, unknown>;
    expect(status).toBe('closed');
    expect(passesStopped).toBe(0);
    expect(standingGrants).toBeDefined();

    for (const role of ['owner', 'admin', 'member', 'viewer']) {
      caller = as(role);
      const read = await closure();
      expect(read.status, role).toBe(200);
      const { closed, closedAt, ...rest } = read.body as Record<string, unknown>;
      expect(closed, role).toBe(true);
      expect(Date.parse(String(said.purgeAfter)) - Date.parse(String(closedAt)), role).toBe(30 * 24 * 60 * 60 * 1000);
      expect(rest, role).toEqual(said);
    }
    // The app password of the IMAP connection, which only they can end.
    const outliving = (said.outlivingAccess as { nl: Array<{ category: string }> }).nl;
    expect(outliving.map((o) => o.category)).toEqual(['credential']);
  });

  it('a window of 0 says that nothing can be reopened', async () => {
    await close(0);
    expect((await closure()).body).toMatchObject({ closed: true, windowDays: 0, canReopenUntil: null });
  });

  it('the last backup’s day is the one promised, whatever the setting says later', async () => {
    vi.stubEnv('BACKUP_RETENTION_DAYS', '7');
    const promised = (await close(7)).body as Record<string, unknown>;
    vi.stubEnv('BACKUP_RETENTION_DAYS', '30');
    const read = (await closure()).body as Record<string, unknown>;
    expect(read.backupRetentionDays).toBe(7);
    expect(read.backupsExpireAt).toBe(promised.backupsExpireAt);
    expect(read.erasureCompletesText).toEqual(promised.erasureCompletesText);
  });

  it('during the Alpha both say that no backups are made, as its conditions do, and the days stay', async () => {
    vi.stubEnv('BACKUP_RETENTION_DAYS', '7');
    const elsewhere = (await close(30)).body as Record<string, unknown>;
    expect(elsewhere.erasureCompletesText).toMatchObject({ en: expect.stringContaining('Backups that still contain it expire') });

    vi.stubEnv('OWNPACE_STAGE', ' Alpha ');
    const read = (await closure()).body as Record<string, unknown>;
    expect(read.erasureCompletesText).toEqual({
      en: expect.stringContaining('There are no backups, apart from one copy before each update, kept up to 7 days.'),
      nl: expect.stringContaining('Er worden geen back-ups gemaakt, op één kopie vlak voor elke update na, die hoogstens 7 dagen wordt bewaard.'),
    });
    expect(read.backupsExpireAt).toBe(elsewhere.backupsExpireAt);

    await reopen();
    const again = (await close(30)).body as Record<string, unknown>;
    expect(again.erasureCompletesText, 'the close’s own answer too').toMatchObject({ en: expect.stringContaining('There are no backups') });
  });

  it('the newest request counts, and one a reopen withdrew does not', async () => {
    await close(90);
    await reopen();
    expect((await closure()).body).toEqual({ closed: false });
    await close(7);
    expect((await closure()).body).toMatchObject({ closed: true, windowDays: 7 });
  });

  it('a close with no erasure record keeps its own two days, and takes the setting for the backups', async () => {
    vi.stubEnv('BACKUP_RETENTION_DAYS', '0');
    await close(30);
    await rows('DELETE FROM erasure_record');
    const read = (await closure()).body as Record<string, unknown>;
    expect(read).toMatchObject({ closed: true, windowDays: 30, backupRetentionDays: 0, backupsExpireAt: read.purgeAfter });
  });

  it('closed by hand, with no closure row: closed, and no day it was never given', async () => {
    await rows("UPDATE tenant SET status = 'closed' WHERE id = $1", [TENANT]);
    expect((await closure()).body).toEqual({ closed: true, closedAt: null, purgeAfter: null });
  });

  it('every answer is the one the spec describes, and names no field the spec leaves out', async () => {
    const door = { name: 'closure', method: 'get', path: '', spec: '/api/tenants/{tenantId}/closure', accepted: 200 } as const;
    const { schema } = CHECKER.responseSchema(door, '200');
    const described = CHECKER.resolve(String(schema.$ref)).properties as Record<string, unknown>;
    const open = (await closure()).body as Record<string, unknown>;
    await close(30);
    const closed = (await closure()).body as Record<string, unknown>;
    await reopen();
    await rows("UPDATE tenant SET status = 'closed' WHERE id = $1", [TENANT]);
    const byHand = (await closure()).body as Record<string, unknown>;
    for (const [which, body] of Object.entries({ open, closed, byHand })) {
      expect(CHECKER.satisfies(schema, body), `${which}: ${JSON.stringify(body)}`).toBe(true);
      expect(Object.keys(described), which).toEqual(expect.arrayContaining(Object.keys(body)));
    }
    // And the other way round: nothing described that no answer carries.
    expect(Object.keys(closed).sort()).toEqual(Object.keys(described).sort());
  });

  it('nobody reads another organisation’s', async () => {
    await close(30);
    caller = { tenantId: NEIGHBOUR, userId: 'sub-neighbour', userRole: 'owner' };
    const theirs = await closure();
    expect(theirs.status).toBe(403);
    expect(theirs.body.error).toBe('another_organisation');
    expect((await closure(NEIGHBOUR)).body).toEqual({ closed: false });
    caller = {};
    expect((await closure()).status).toBe(401);
  });
});

describe('what the operator is told', () => {
  it('which organisation, from which day, and whose accounts to remove, in English', async () => {
    const { body } = await close(30);
    const mail = await oneMail();
    expect(mail.to).toEqual(['ops@example.test']);
    expect(mail.subject).toBe('Ownpace — an organisation was closed by its owner');
    expect(mail.body).toContain(`Organisation: ${TENANT}`);
    expect(mail.body).toContain(`Its data is erased on ${(body.purgeAfter as string).slice(0, 10)} (they chose 30 days).`);
    expect(mail.body.match(/idp-strays\.sh --subject \S+ --remove/g)).toEqual([
      'idp-strays.sh --subject sub-admin-0144 --remove',
      'idp-strays.sh --subject sub-former-0144 --remove',
      'idp-strays.sh --subject sub-owner-0144 --remove',
    ]);
    expect(mail.body).toContain("Google's list of test users");
  });

  it('and nobody’s name or address, nor the organisation’s name', async () => {
    await close(0);
    const { body, subject } = await oneMail();
    expect(`${subject}\n${body}`).not.toMatch(/@|eva|jan\b|anna|De Boer|pending:/i);
    expect(body).toContain('within the hour');
    expect(body).not.toContain('can reopen it');
  });

  it('the same accounts the runbook’s own statement names', async () => {
    const byHand = (await rows(theRunbooksStatement())).map((r) => String(Object.values(r)[0])).sort();
    await close(7);
    const { body } = await oneMail();
    expect([...body.matchAll(/--subject (\S+)/g)].map((m) => m[1])).toEqual(byHand);
    expect(byHand).toHaveLength(3);
  });

  it('nothing, for a close that was refused', async () => {
    caller = as('admin');
    expect((await close(30)).status).toBe(403);
    caller = owner;
    expect((await close(1)).status).toBe(400);
    expect((await close(30)).status).toBe(200);
    await oneMail();
    expect((await close(7)).status).toBe(409);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(operators()).toHaveLength(1);
    expect(theirs()).toHaveLength(1);
  });

  it.each([
    ['no mail is set up', { enabled: false, reason: 'SMTP_HOST is not set' }, '(off)'],
    ['the mail server refuses', { smtp: { host: '' } }, '(failed)'],
  ])('when %s: the owner has their answer, and the log says what is left by hand', async (_name, config, said) => {
    channel(config);
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => {});
    vi.spyOn(log, 'error').mockImplementation(() => {});
    expect((await close(30)).status).toBe(200);
    await vi.waitFor(() => expect(warned).toHaveBeenCalled());
    await vi.waitFor(() => expect(warned.mock.calls.map(String).join('\n')).toContain('section 4'));
    const line = warned.mock.calls.map(String).find((l) => l.includes('section 4'))!;
    expect(line).toContain(TENANT);
    expect(line).toContain(said);
    expect(line).toContain('Tenant offboarding, section 4');
    expect(line).not.toContain('sub-');
  });

  it('at most three times a day for one organisation, which can close and reopen in turn', async () => {
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => {});
    const held = (words: string) => warned.mock.calls.map(String).filter((line) => line.includes(words)).length;
    for (let i = 1; i <= CLOSURE_MAILS_PER_DAY.max + 1; i += 1) {
      expect((await close(7)).status).toBe(200);
      expect((await reopen()).status).toBe(200);
      // Each counted apart: the operator's use up none of the organisation's.
      await vi.waitFor(() => {
        expect(operators().length + held('closed again today')).toBe(i);
        expect(theirs().length + held('(limited)')).toBe(i);
      });
    }
    expect(operators()).toHaveLength(CLOSURE_MAILS_PER_DAY.max);
    expect(theirs()).toHaveLength(CLOSURE_MAILS_PER_DAY.max);
  });
});

describe('what its own people are told (0189 T22)', () => {
  /** The day the close answered, as the mail writes it. */
  const inWords = (day: unknown, locale: 'en-GB' | 'nl-NL') =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(String(day)));

  beforeEach(async () => {
    vi.stubEnv('WEB_URL', 'https://app.example.test/');
    vi.stubEnv('LEGAL_SITE_URL', 'https://ownpace.example.test');
    vi.stubEnv('BACKUP_RETENTION_DAYS', '7');
    await rows(`UPDATE tenant SET settings = '{"notifications":{"locale":"nl"}}'::jsonb WHERE id = $1`, [TENANT]);
  });
  afterEach(async () => {
    await rows(`UPDATE tenant SET settings = '{}'::jsonb WHERE id = $1`, [TENANT]);
  });

  it('its active owners and admins, in its language: who closed it, until when, and what only they can end', async () => {
    const { body } = await close(30);
    const mail = await oneOfTheirs();
    expect([...mail.to].sort()).toEqual(['eva@example.test', 'jan@example.test']);
    expect(mail.subject).toBe('Ownpace — Familie De Boer is gesloten');
    expect(mail.body).toContain('Organisatie: Familie De Boer\nGesloten door: eva@example.test\n');
    // The days the close promised, in words, and the same sentence it answered.
    const erased = inWords(body.purgeAfter, 'nl-NL');
    expect(mail.body).toContain(`Heropenen kan tot ${erased}.`);
    expect(mail.body).toContain('\nhttps://app.example.test/tenants\n');
    expect(mail.body).toContain(
      (body.erasureCompletesText as { nl: string }).nl
        .replace(String(body.purgeAfter).slice(0, 10), erased)
        .replace(String(body.backupsExpireAt).slice(0, 10), inWords(body.backupsExpireAt, 'nl-NL')),
    );
    expect(mail.body).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(mail.body).toMatch(/\nhttps:\/\/ownpace\.example\.test\/\S+\n/);
    for (const access of (body.outlivingAccess as { nl: Array<{ heading: string; body: string; where: string }> }).nl) {
      expect(mail.body).toContain(`  - ${access.heading}: ${access.body} (${access.where})`);
    }
  });

  it('that it goes at once and for good with a window of 0, in English where nobody chose a language', async () => {
    await rows(`UPDATE tenant SET settings = '{}'::jsonb WHERE id = $1`, [TENANT]);
    await close(0);
    const mail = await oneOfTheirs();
    expect(mail.subject).toBe('Ownpace — Familie De Boer is closed');
    expect(mail.body).toContain('Its data is erased within about an hour. You cannot undo this.');
    expect(mail.body).not.toContain('https://app.example.test');
  });

  it('nothing, where nobody ever signed in to it, and the log says so', async () => {
    await rows(`UPDATE tenant_member SET status = 'invited' WHERE tenant_id = $1`, [TENANT]);
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => {});
    expect((await close(30)).status).toBe(200);
    await vi.waitFor(() => expect(warned.mock.calls.map(String).join('\n')).toContain('were not mailed (nobody)'));
    expect(theirs()).toEqual([]);
  });

  it.each([
    ['no mail is set up', { enabled: false, reason: 'SMTP_HOST is not set' }, '(off)'],
    ['the mail server refuses', { smtp: { host: '' } }, '(failed)'],
  ])('when %s: the owner has their answer, and the log says so by its id alone', async (_name, config, said) => {
    channel(config);
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => {});
    vi.spyOn(log, 'error').mockImplementation(() => {});
    expect((await close(30)).status).toBe(200);
    const about = (l: string) => l.includes('its own people were not mailed') && l.includes(said);
    await vi.waitFor(() => expect(warned.mock.calls.map(String).some(about)).toBe(true));
    const line = warned.mock.calls.map(String).find(about)!;
    expect(line).toContain(TENANT);
    expect(line).not.toMatch(/@|De Boer/);
  });
});
