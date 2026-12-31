// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FINISHED MIGRATION IS MAILED (workplan 0189 T22, finding F34; the owner,
 * 2026-12-29: *"ok, in that order"*).
 *
 * The managed service told nobody when a migration finished. Its app said it
 * on the Finish page, to whoever pressed the last *End*. Now the request of
 * that press mails the organisation's active owners and admins, in its
 * language: whose migration it is, what was not copied, what not to do yet
 * with the old account, and the page.
 *
 * What the mail says, word for word, is `a-migration-is-finished.unit.test.ts`
 * in `@openmig/shared`. Here it is what the two doors add: when it goes, to
 * whom, with which numbers, and that it is never in the way of the press.
 *
 * PGlite as `app_user`, both migration chains, the real routes with only
 * `authenticate` stubbed, and the relay replaced by a list of what it was
 * handed. UUID family 0189f230-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { log, type CompletionReport } from '@openmig/shared';

const P = '0189f230-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const CONN = `${P}11`;
const BOX = `${P}21`;
/** Anna's: mail and calendars. */
const MAIL = `${P}31`;
/** Anna's other one: files. */
const FILES = `${P}32`;
/** Anna's test migration, which is deleted and never finished (workplan 0162). */
const A_TEST = `${P}33`;
const ANNA = `${P}41`;

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'pat', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

/** Every mail the relay was handed; it refuses a channel with no host. */
const mails: Array<{ to: readonly string[]; subject: string; body: string }> = [];
vi.mock('@openmig/connectors', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@openmig/connectors')>();
  return {
    ...actual,
    smtpTransport:
      (smtp: { host?: string } | null) => async (mail: { to: readonly string[]; subject: string; body: string }) => {
        if (!smtp?.host) throw new Error('no SMTP host');
        mails.push(mail);
      },
  };
});

const { default: migrationRoutes } = await import('./index.ts');
const { __setChannelForTests } = await import('../../access-notify.ts');
const { __forgetFinishMailsForTests, FINISH_MAILS_PER_DAY } = await import('./finish-mail.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<Record<string, unknown>>(text, params)).rows;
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
      settings: { from: 'ownpace@example.test', to: ['ops@example.test'], locale: 'en' },
      ...config,
    },
  } as unknown as Parameters<typeof __setChannelForTests>[0]);

const end = (domain: string, force = false) =>
  request(app).post(`/api/migrations/${MAIL}/domains/${domain}/end${force ? '?force=true' : ''}`).send();
const keep = (domain: string) => request(app).post(`/api/migrations/${MAIL}/domains/${domain}/keep`).send();
const finish = (force = false) => request(app).post(`/api/migrations/${MAIL}/finish${force ? '?force=true' : ''}`).send();

/** The mail goes out after the answer, so a case waits for it. */
const oneMail = () => vi.waitFor(() => expect(mails).toHaveLength(1)).then(() => mails[0]!);
/** And where none may go, long enough for one that should not. */
const noMail = async () => {
  await new Promise((resolve) => setTimeout(resolve, 60));
  expect(mails).toEqual([]);
};

/** One item of `domain` in `status`; a failure waits on a decision from five attempts. */
async function anItem(domain: string, key: string, status: string): Promise<void> {
  await sql(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, display_name, status, attempt_count, last_error)
     VALUES ($1, $2, $3, 'c', $4, $4, $4, $5, $6, $7)`,
    [TENANT, MAIL, domain, key, status, status === 'copied' ? 1 : 5, status === 'copied' ? null : 'refused'],
  );
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql(`INSERT INTO tenant (id, name) VALUES ($1, 'Familie De Boer')`, [TENANT]);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1, $2, 'source', 'imap', 'i', '{}'::jsonb, 'connected')`,
    [CONN, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1, $2, $3, 'user', 'm@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  for (const [id, name, marker] of [
    [MAIL, 'Gmail to Soverin', null],
    [FILES, 'Drive to Nextcloud', null],
    [A_TEST, 'A test', '[Ownpace-test]'],
  ]) {
    await sql(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name, test_marker, target_folder_prefix)
       VALUES ($1, $2, $3, 'active', $4, $5, $4)`,
      [id, TENANT, BOX, name, marker],
    );
  }
  await sql(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, 'Anna')`, [ANNA, TENANT]);
  for (const domain of ['email', 'calendar']) {
    await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [TENANT, MAIL, domain]);
  }
  // Both migration chains in an in-memory Postgres, as its neighbours have it.
}, 120_000);

afterAll(async () => {
  await driver.end?.();
  __setChannelForTests(null);
});

beforeEach(async () => {
  mails.length = 0;
  __forgetFinishMailsForTests();
  channel();
  vi.stubEnv('WEB_URL', 'https://app.example.test/');
  await sql(`UPDATE tenant SET settings = '{"notifications":{"locale":"nl"}}'::jsonb WHERE id = $1`, [TENANT]);
  await sql(`DELETE FROM tenant_member WHERE tenant_id = $1`, [TENANT]);
  // An owner and an admin who signed in, one invited who never did, and one removed.
  await sql(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES
       ($1, 'pat', 'pat@example.invalid', 'owner', 'active'),
       ($1, 'sam', 'sam@example.invalid', 'admin', 'active'),
       ($1, 'later', 'later@example.invalid', 'admin', 'invited'),
       ($1, 'gone', 'gone@example.invalid', 'owner', 'removed')`,
    [TENANT],
  );
  await sql(`DELETE FROM person_migration WHERE tenant_id = $1`, [TENANT]);
  await sql(`INSERT INTO person_migration (mapping_id, tenant_id, person_id) VALUES ($1, $2, $3)`, [MAIL, TENANT, ANNA]);
  await sql(`UPDATE mailbox_mapping SET status = 'cutover', source_secret_ref = NULL WHERE id = $1`, [MAIL]);
  await sql(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [FILES]);
  await sql(`DELETE FROM path_lifecycle WHERE mapping_id = $1`, [MAIL]);
  await sql(`DELETE FROM item WHERE mapping_id = $1`, [MAIL]);
  for (const domain of ['email', 'calendar']) {
    await sql(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1, $2, $3, 'cutover', now())`,
      [TENANT, MAIL, domain],
    );
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('a finished migration is mailed (0189 T22)', () => {
  it('the press that ends the last data type mails the owners and admins, in their language', async () => {
    expect((await end('email')).status).toBe(200);
    await noMail();

    expect((await end('calendar')).body).toMatchObject({ migration: { to: 'done' } });
    const mail = await oneMail();
    expect([...mail.to].sort()).toEqual(['pat@example.invalid', 'sam@example.invalid']);
    expect(mail.subject).toBe('Ownpace — de migratie van Anna is afgerond');
    expect(mail.body).toContain('Migratie: Gmail to Soverin\nPersoon: Anna\n');
    expect(mail.body.split('\n').at(-1)).toBe(`https://app.example.test/mappings/${MAIL}/finish`);
    expect(mail.body).not.toContain('niet gekopieerd');
  });

  it('and so does the press that finishes the whole of it', async () => {
    await sql(`UPDATE tenant SET settings = '{}'::jsonb WHERE id = $1`, [TENANT]);
    expect((await finish()).body).toMatchObject({ action: 'finish', mappingId: MAIL });
    expect((await oneMail()).subject).toBe("Ownpace — Anna's migration is finished");
  });

  it('says how much was not copied: what still failed and what was left behind, of every data type', async () => {
    await anItem('email', 'arrived', 'copied');
    await anItem('email', 'left', 'left_behind');
    await anItem('email', 'failed-1', 'failed');
    await anItem('calendar', 'failed-2', 'failed');
    // Forced, over what waits on a decision: the page asks first, and the mail says what it left.
    expect((await end('email', true)).status).toBe(200);
    expect((await end('calendar', true)).status).toBe(200);
    expect((await oneMail()).body).toContain('3 items zijn niet gekopieerd. In het rapport staat welke, en waarom.');
    // And so it does (2026-12-30): each of the three by its name, and no other.
    const { report } = (await request(app).get(`/api/migrations/${MAIL}/completion-report`)).body as { report: CompletionReport };
    expect(report.notCopied!.reduce((sum, group) => sum + group.count, 0)).toBe(3);
    expect(report.notCopied!.flatMap((group) => group.items.map((item) => item.name)).sort()).toEqual(['failed-1', 'failed-2', 'left']);
    expect(report.notCopied!.every((group) => group.why.nl !== '')).toBe(true);
  });

  it('promises only why, of an account the person connected themselves: the report names nothing of theirs', async () => {
    await sql(`UPDATE mailbox_mapping SET source_secret_ref = 'of-the-person' WHERE id = $1`, [MAIL]);
    await anItem('email', 'left', 'left_behind');
    await finish();
    expect((await oneMail()).body).toContain('1 item is niet gekopieerd. In het rapport staat waarom.');
    const { report } = (await request(app).get(`/api/migrations/${MAIL}/completion-report`)).body as { report: CompletionReport };
    expect(report.notCopied).toMatchObject([{ count: 1, items: [], namesWithheld: true }]);
  });

  it("says that another of the person's is not finished, and counts no test migration", async () => {
    for (const id of [FILES, A_TEST]) {
      await sql(`INSERT INTO person_migration (mapping_id, tenant_id, person_id) VALUES ($1, $2, $3)`, [id, TENANT, ANNA]);
    }
    await finish();
    const mail = await oneMail();
    expect(mail.subject).toBe('Ownpace — een migratie van Anna is afgerond');
    expect(mail.body).toContain('Anna heeft nog 1 migratie die niet is afgerond.');

    // The last of them.
    mails.length = 0;
    __forgetFinishMailsForTests();
    await sql(`UPDATE mailbox_mapping SET status = 'done' WHERE id = $1`, [FILES]);
    await sql(`UPDATE mailbox_mapping SET status = 'cutover' WHERE id = $1`, [MAIL]);
    await finish();
    expect((await oneMail()).subject).toBe('Ownpace — de migratie van Anna is afgerond');
  });

  it('names nobody where the migration is nobody’s, and links nothing where no address is set', async () => {
    await sql(`DELETE FROM person_migration WHERE tenant_id = $1`, [TENANT]);
    vi.stubEnv('WEB_URL', '');
    await finish();
    const mail = await oneMail();
    expect(mail.subject).toBe('Ownpace — de migratie is afgerond');
    expect(mail.body).not.toMatch(/Persoon|undefined|https?:/);
  });

  it('goes once: not for a press that changed nothing, was refused, or kept a data type copying', async () => {
    await anItem('email', 'failed-1', 'failed');
    expect((await end('email')).status).toBe(409);
    expect((await finish()).status).toBe(409);
    expect((await keep('calendar')).status).toBe(200);
    await noMail();

    expect((await finish(true)).status).toBe(200);
    await oneMail();
    // Finished already: nothing changes, and nothing is said again.
    expect((await finish()).body).toMatchObject({ alreadyDone: true });
    expect((await end('email', true)).body).toMatchObject({ changed: false });
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(mails).toHaveLength(1);
  });

  it.each([
    ['no mail is set up', { enabled: false, reason: 'SMTP_HOST is not set' }, '(off)'],
    ['the mail server refuses', { smtp: { host: '' } }, '(failed)'],
  ])('when %s: the press has its answer, and the log says so by the migration alone', async (_name, config, said) => {
    channel(config);
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => {});
    vi.spyOn(log, 'error').mockImplementation(() => {});
    expect((await finish()).status).toBe(200);
    await vi.waitFor(() => expect(warned.mock.calls.map(String).join('\n')).toContain(said));
    const line = warned.mock.calls.map(String).find((l) => l.includes(said))!;
    expect(line).toContain(MAIL);
    expect(line).not.toMatch(/Anna|@example/);
  });

  it('says so in the log where the organisation has nobody active to tell', async () => {
    await sql(`UPDATE tenant_member SET status = 'removed' WHERE tenant_id = $1`, [TENANT]);
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => {});
    expect((await finish()).status).toBe(200);
    await vi.waitFor(() => expect(warned.mock.calls.map(String).join('\n')).toContain('no active owner or admin'));
    await noMail();
  });

  it('at most three a day for one migration, which can be ended and kept in turn', async () => {
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => {});
    const held = () => warned.mock.calls.map(String).filter((l) => l.includes('finished again today')).length;
    expect((await end('email')).status).toBe(200);
    for (let i = 1; i <= FINISH_MAILS_PER_DAY.max + 1; i += 1) {
      expect((await end('calendar')).body).toMatchObject({ migration: { to: 'done' } });
      await vi.waitFor(() => expect(mails.length + held()).toBe(i));
      expect((await keep('calendar')).status).toBe(200);
    }
    expect(mails).toHaveLength(FINISH_MAILS_PER_DAY.max);
  });
});
