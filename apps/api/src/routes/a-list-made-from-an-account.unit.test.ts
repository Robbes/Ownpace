// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE LIST OF WHO WRITES, MADE FROM AN ACCOUNT, ON MANAGED (ADR-0056 and its
 * amendment log; workplan 0188 §12).
 *
 * The owner, on first using the list (2026-12-26): *"I want to use this new
 * features after a mailbox was added as an account. So, even before it was
 * added within a migration."* So a list can hang on an account that is in no
 * migration of mail, behind a switch of its own. These cases hold what that
 * must not break:
 *
 *  - OFF UNLESS SOMEBODY SET IT. With the list's own switch on and nothing
 *    else, no account is named and every account's door refuses: the privacy
 *    policy does not say this yet.
 *  - ONLY AN ACCOUNT A LIST MAY HANG ON: one mail is copied from, that carries
 *    mail, holds its own sign-in, is in no migration of mail and in no test
 *    organisation. Each other is refused with what is in the way.
 *  - ITS LIST IS ITS YES'S MEMBER'S. An account is with no person, so the yes
 *    says whose mailbox it is, to a notice of its own. After it, no other
 *    member reads, uses, replaces or deletes the list, whatever their role,
 *    and is not even told the account has one.
 *  - NOTHING IS READ BEFORE THE YES, the scan's payload carries ids only, and
 *    a sender is read again from the account's own mailbox.
 *  - IT GOES ALONG INTO A MIGRATION. Once the account is read by a migration
 *    of its member, the list is that migration's: the same senders and marks.
 *    Not somebody else's list, and not one that is being read.
 *
 * On PGlite with both chains, as `app_user` under row security, with the
 * old mailbox a seeded one in memory: no door here reaches a provider.
 *
 * UUID family 0188acc0-…, unused elsewhere in the repo. Senders are invented.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { parse } from 'yaml';
import { pgliteDriver, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { CORRESPONDENT_ACCOUNT_NOTICE, CORRESPONDENT_NOTICE, type MailFolder } from '@openmig/shared';
import { ledgerScanStore, scanCorrespondents } from '@openmig/orchestration/correspondent-scan';
import { SeededMailbox, accountMail, everydayMail, newsletter, personalMail } from '@openmig/orchestration/__testing__/who-writes-fakes';

const P = '0188acc0-e29b-41d4-a716-4466554400';
const OURS = `${P}01`;
const THEIRS = `${P}02`;
/** Jan's old mailbox, added as an account and in no migration. */
const ACCOUNT = `${P}10`;
/** A second account in no migration: what Els makes hers. */
const ELS_ACCOUNT = `${P}11`;
/** An account a migration of mail reads: its list is that migration's. */
const IN_A_MIGRATION = `${P}12`;
/** An account mail is copied TO. */
const DESTINATION = `${P}13`;
/** An account saved for a person to connect: it holds no sign-in of its own. */
const WAITING = `${P}14`;
/** A drive: no mailbox. */
const DRIVE = `${P}15`;
/** Another organisation's account. */
const THEIR_ACCOUNT = `${P}16`;
/** An account that is put into a migration in the course of a case. */
const MOVING = `${P}17`;
/** The migration that reads IN_A_MIGRATION, and Jan's. */
const JANS = `${P}31`;
/** The migration MOVING is put into. */
const JANS_NEW = `${P}32`;
const JAN = 'sub-jan';
const ELS = 'sub-els';

let driver: LedgerDriver;
let caller: { tenantId?: string; userId?: string; userRole?: string } = {};
/** The old mailbox, by account or by migration: what the doors and the scan read. */
const mailboxes = new Map<string, SeededMailbox>();

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (!caller.tenantId) return void res.status(401).json({ error: 'not_signed_in', message: 'Unauthorized' });
      Object.assign(req, caller);
      next();
    },
    getDbPool: () => driver,
  };
});

const { enqueued } = vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
  return { enqueued: [] as Array<{ taskId: string; payload: Record<string, unknown>; options: Record<string, unknown> }> };
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('../__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), (taskId, payload, options) => {
    enqueued.push({ taskId, payload, options: { ...options } });
    return `run-${enqueued.length}`;
  }),
);

// The old mailbox is a seeded one in memory, whichever way it is opened.
const { opened } = vi.hoisted(() => ({ opened: [] as Array<{ by: 'account' | 'migration'; id: string }> }));
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const open = (by: 'account' | 'migration') => async (_pool: unknown, _tenantId: string, id: string) => {
    opened.push({ by, id });
    const source = mailboxes.get(id);
    if (source === undefined) throw new Error(`no seeded mailbox for ${id}`);
    return { source, close: async () => {} };
  };
  return { ...actual, buildDomainDepsFromMapping: open('migration'), buildMailSourceForAccount: open('account') };
});

const { default: routes } = await import('./correspondents.ts');

const app = express();
app.use(express.json());
app.use('/api/correspondents', routes);

const as = (userId: string, tenantId = OURS, userRole = 'member') => {
  caller = { tenantId, userId, userRole };
};

async function owner(statement: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(statement, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

type Schema = { properties?: Record<string, unknown>; required?: string[] };
const SPEC = parse(readFileSync(join(import.meta.dirname, '..', '..', 'docs', 'openapi.yaml'), 'utf8')) as {
  components: { schemas: Record<string, Schema> };
  paths: Record<string, unknown>;
};
function shapedAs(name: string, body: Record<string, unknown>): void {
  const schema = SPEC.components.schemas[name];
  expect(schema, `openapi.yaml has no schema ${name}`).toBeDefined();
  expect(Object.keys(body).sort(), name).toEqual(Object.keys(schema!.properties ?? {}).sort());
}
/** A refusal of the list's: its code, and its sentence in both languages. */
function refused(res: request.Response, status: number, error: string): void {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  expect(res.body.error).toBe(error);
  expect(typeof res.body.message).toBe('string');
  expect(typeof res.body.messageNl).toBe('string');
  expect(res.body.message).not.toBe(res.body.messageNl);
  const codes = (SPEC.components.schemas.CorrespondentRefusal!.properties!.error as { enum: string[] }).enum;
  expect(codes, `openapi.yaml does not name ${error}`).toContain(error);
}

const INBOX: MailFolder = { path: 'INBOX', specialUse: 'inbox' };

function anOldMailbox(): SeededMailbox {
  return (
    new SeededMailbox([INBOX])
      .put(
        'INBOX',
        newsletter(1, '2026-10-01T10:00:00Z'),
        personalMail(2, '2026-10-02T10:00:00Z'),
        accountMail(3, '2026-10-03T10:00:00Z'),
        newsletter(4, '2026-11-01T10:00:00Z'),
      )
      // A mailbox's everyday mail, stamped by its provider as all of it is.
      .put('INBOX', ...everydayMail(20))
  );
}

/** An account as the Accounts page saves one: its settings name its address, and its record is not read here. */
async function account(
  id: string,
  tenant: string,
  address: string,
  over: { role?: string; kind?: string; type?: string; status?: string; secret?: string | null } = {},
): Promise<void> {
  const config = { type: over.type ?? 'imap-oauth2', host: 'imap.old.example', port: 993, user: address };
  await owner(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
     VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)`,
    [id, tenant, over.role ?? 'source', over.kind ?? 'imap', `Mail of ${address}`, JSON.stringify(config), over.status ?? 'connected', over.secret === undefined ? 'a-sealed-record' : over.secret],
  );
}

/** Put an account into a migration that copies these data types, with this person. */
async function putIntoAMigration(accountId: string, mapping: string, address: string, personId: string, domains = ['email']): Promise<void> {
  const mailbox = mapping.replace(/-4466554400(\d\d)$/, '-4466554402$1');
  await owner(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address, external_id) VALUES ($1,$2,$3,'user',$4,'primary')`, [
    mailbox,
    OURS,
    accountId,
    address,
  ]);
  await owner(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [mapping, OURS, mailbox]);
  for (const domain of domains) {
    await owner('INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)', [OURS, mapping, domain]);
    await owner(`INSERT INTO migration_status (tenant_id, mapping_id, domain, state) VALUES ($1,$2,$3,'in_progress')`, [OURS, mapping, domain]);
  }
  await owner('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [mapping, personId, OURS]);
}
const takeOutOfItsMigration = (mapping: string) => owner('DELETE FROM mailbox_mapping WHERE id = $1', [mapping]);

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await owner(`INSERT INTO tenant (id, name) VALUES ($1,'Ours'), ($2,'Theirs')`, [OURS, THEIRS]);
  for (const [tenant, subject, role] of [
    [OURS, JAN, 'owner'],
    [OURS, ELS, 'admin'],
    [THEIRS, 'sub-them', 'owner'],
  ] as const) {
    await owner(`INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES ($1,$2,$3,$4,'active')`, [
      tenant,
      subject,
      `${subject}@example.org`,
      role,
    ]);
  }
  await owner('INSERT INTO person (id, tenant_id, display_name, user_id) VALUES ($1,$2,$3,$4)', [`${P}41`, OURS, 'Jan', JAN]);
  await owner('INSERT INTO person (id, tenant_id, display_name, user_id) VALUES ($1,$2,$3,$4)', [`${P}42`, OURS, 'Els', ELS]);

  await account(ACCOUNT, OURS, 'jan@old.example');
  await account(ELS_ACCOUNT, OURS, 'els@old.example');
  await account(IN_A_MIGRATION, OURS, 'jan2@old.example');
  await account(DESTINATION, OURS, 'jan@new.example', { role: 'target' });
  await account(WAITING, OURS, 'kid@old.example', { status: 'error', secret: null });
  await account(DRIVE, OURS, 'jan@drive.example', { kind: 'google_drive', type: 'google-drive' });
  await account(THEIR_ACCOUNT, THEIRS, 'them@old.example');
  await account(MOVING, OURS, 'jan3@old.example');
  await putIntoAMigration(IN_A_MIGRATION, JANS, 'jan2@old.example', `${P}41`);
}, 120_000);

afterAll(async () => {
  delete process.env.OWNPACE_WHO_WRITES;
  delete process.env.OWNPACE_WHO_WRITES_ACCOUNTS;
  delete process.env.OWNPACE_STAGE;
  await driver?.end();
});

beforeEach(async () => {
  enqueued.length = 0;
  opened.length = 0;
  process.env.OWNPACE_WHO_WRITES = 'true';
  process.env.OWNPACE_WHO_WRITES_ACCOUNTS = 'true';
  process.env.OWNPACE_STAGE = 'alpha';
  mailboxes.clear();
  for (const id of [ACCOUNT, ELS_ACCOUNT, MOVING, JANS, JANS_NEW]) mailboxes.set(id, anOldMailbox());
  await takeOutOfItsMigration(JANS_NEW);
  await owner('DELETE FROM mailbox WHERE connection_id = $1', [MOVING]);
  await owner('DELETE FROM correspondent_list');
  await owner('DELETE FROM address_change');
  await owner('DELETE FROM audit_log');
  await owner('DELETE FROM test_organisation');
  as(JAN, OURS, 'owner');
});

const at = (accountId: string) => `/api/correspondents/accounts/${accountId}`;
const DOORS = (accountId: string, sender = `${P}99`) =>
  [
    ['get', at(accountId), undefined],
    ['put', `${at(accountId)}/consent`, { notice: CORRESPONDENT_ACCOUNT_NOTICE }],
    ['post', `${at(accountId)}/scan`, undefined],
    ['get', `${at(accountId)}/senders/${sender}`, undefined],
    ['post', `${at(accountId)}/senders/${sender}/actions`, { action: 'stopped' }],
  ] as const;
const press = (verb: 'get' | 'put' | 'post' | 'delete', path: string, body?: Record<string, unknown>) =>
  body === undefined ? request(app)[verb](path) : request(app)[verb](path).send(body);

const yes = (accountId = ACCOUNT) => request(app).put(`${at(accountId)}/consent`).send({ notice: CORRESPONDENT_ACCOUNT_NOTICE });
const rowsOfLists = () => owner('SELECT anchor_id, mapping_id, connection_id, consented_by, notice FROM correspondent_list ORDER BY consented_at');

/** A yes, a scan pressed, and the scan run as the worker would run it. */
async function aList(accountId = ACCOUNT, address = 'jan@old.example'): Promise<void> {
  expect((await yes(accountId)).status).toBe(200);
  expect((await request(app).post(`${at(accountId)}/scan`)).status).toBe(202);
  await scanCorrespondents({
    source: mailboxes.get(accountId)!,
    store: ledgerScanStore(driver, OURS, accountId),
    deadline: new Date(Date.now() + 60_000),
    ownAddress: [address],
  });
}
const sendersOf = async (path: string): Promise<Array<Record<string, any>>> => (await request(app).get(path)).body.senders;

describe('off unless somebody set its own switch', () => {
  beforeEach(() => {
    delete process.env.OWNPACE_WHO_WRITES_ACCOUNTS;
  });

  it('the first door names no account, while the list itself is on', async () => {
    const res = await request(app).get('/api/correspondents');
    expect(res.status).toBe(200);
    shapedAs('CorrespondentOverview', res.body);
    expect(res.body.enabled).toBe(true);
    expect(res.body.accounts).toEqual([]);
    // Jan's migration is named as it always was.
    expect(res.body.mailboxes.map((mailbox: { mappingId: string }) => mailbox.mappingId)).toEqual([JANS]);
  });

  it.each(['', 'TRUE', '1', 'yes'])('every door of an account refuses accounts_not_enabled for %j, and reads, writes and starts nothing', async (value) => {
    process.env.OWNPACE_WHO_WRITES_ACCOUNTS = value;
    for (const [verb, path, body] of DOORS(ACCOUNT)) refused(await press(verb, path, body), 409, 'accounts_not_enabled');
    expect(await rowsOfLists()).toEqual([]);
    expect(enqueued).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('its switch alone turns nothing on: the list’s own must be on too', async () => {
    process.env.OWNPACE_WHO_WRITES_ACCOUNTS = 'true';
    delete process.env.OWNPACE_WHO_WRITES;
    expect((await request(app).get('/api/correspondents')).body).toEqual({ enabled: false, mailboxes: [], accounts: [] });
    for (const [verb, path, body] of DOORS(ACCOUNT)) refused(await press(verb, path, body), 409, 'not_enabled');
  });

  it('a yes can still be taken back with the switch off again', async () => {
    process.env.OWNPACE_WHO_WRITES_ACCOUNTS = 'true';
    expect((await yes()).status).toBe(200);
    delete process.env.OWNPACE_WHO_WRITES_ACCOUNTS;
    const res = await request(app).delete(at(ACCOUNT));
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.consent).toBeNull();
    expect(await rowsOfLists()).toEqual([]);
  });
});

describe('which accounts a list can be made from', () => {
  it('the first door names the accounts in no migration of mail that hold their own sign-in, and no other', async () => {
    const res = await request(app).get('/api/correspondents');
    shapedAs('CorrespondentOverview', res.body);
    expect(res.body.accounts).toEqual([
      { accountId: ACCOUNT, mailbox: 'jan@old.example', consented: false },
      { accountId: ELS_ACCOUNT, mailbox: 'els@old.example', consented: false },
      { accountId: MOVING, mailbox: 'jan3@old.example', consented: false },
    ]);
    // Not the destination, the drive, the one that waits for its person, the one in a
    // migration (named under its migration instead), or another organisation's.
    // The one in a migration is named with its account, so that the Accounts page leads
    // from that account's row to the migration's list: one list a mailbox, never two.
    expect(res.body.mailboxes).toEqual([
      { mappingId: JANS, mailbox: 'jan2@old.example', consented: false, cannotStart: null, accountId: IN_A_MIGRATION },
    ]);
  });

  it('a colleague is told nothing of an account that a migration of somebody else’s reads, whatever their role', async () => {
    as(ELS, OURS, 'admin');
    const hers = (await request(app).get('/api/correspondents')).body;
    // Neither a list of her own to make from it, nor the way to Jan's.
    expect(hers.accounts.map((a: { accountId: string }) => a.accountId)).not.toContain(IN_A_MIGRATION);
    expect(hers.mailboxes.map((m: { accountId: string | null }) => m.accountId)).not.toContain(IN_A_MIGRATION);
    expect(JSON.stringify(hers)).not.toContain(JANS);
  });

  it.each([
    ['a destination', DESTINATION, 409, 'not_a_source_account'],
    ['a drive', DRIVE, 409, 'account_has_no_mail'],
    ['an account a migration of mail reads', IN_A_MIGRATION, 409, 'in_a_migration'],
    ['an account that waits for its person', WAITING, 409, 'account_not_connected'],
    ['another organisation’s account', THEIR_ACCOUNT, 404, 'account_not_found'],
    ['an account that is not there', `${P}98`, 404, 'account_not_found'],
    ['an id that is no id', 'jan-old-example', 404, 'account_not_found'],
  ])('refuses %s at every door, and reads, writes and starts nothing', async (_what, id, status, code) => {
    for (const [verb, path, body] of DOORS(id)) refused(await press(verb, path, body), status, code);
    expect(await rowsOfLists()).toEqual([]);
    expect(enqueued).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('says which migration the list of an account in one is on', async () => {
    const res = await request(app).get(at(IN_A_MIGRATION));
    refused(res, 409, 'in_a_migration');
    expect(res.body.mappingId).toBe(JANS);
  });

  it('a migration that copies no mail leaves its account’s list where it is', async () => {
    await putIntoAMigration(MOVING, JANS_NEW, 'jan3@old.example', `${P}41`, ['calendar']);
    expect((await request(app).get(at(MOVING))).status).toBe(200);
  });

  // A test organisation reads only what is marked, and a marker is a migration's (ADR-0053).
  it('makes no list from an account in a test organisation', async () => {
    await owner(`INSERT INTO test_organisation (tenant_id, marker, marked_by) VALUES ($1, '[Ownpace-test]', 'an-operator')`, [OURS]);
    for (const [verb, path, body] of DOORS(ACCOUNT)) refused(await press(verb, path, body), 409, 'not_in_a_test_organisation');
    expect((await request(app).get('/api/correspondents')).body.accounts).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('has no door for somebody who is not signed in', async () => {
    caller = {};
    for (const [verb, path, body] of DOORS(ACCOUNT)) expect((await press(verb, path, body)).status).toBe(401);
    expect((await request(app).delete(at(ACCOUNT))).status).toBe(401);
  });
});

describe('the yes comes first, and says whose mailbox it is', () => {
  it('before it, the list says nothing was read, and no scan starts', async () => {
    const res = await request(app).get(at(ACCOUNT));
    expect(res.status).toBe(200);
    shapedAs('CorrespondentListView', res.body);
    expect(res.body).toEqual({
      of: 'account',
      mappingId: null,
      accountId: ACCOUNT,
      mailbox: 'jan@old.example',
      notice: CORRESPONDENT_ACCOUNT_NOTICE,
      consent: null,
      scan: null,
      cannotStart: null,
      address: { changes: false },
      senders: [],
    });
    refused(await request(app).post(`${at(ACCOUNT)}/scan`), 409, 'no_yes');
    refused(await request(app).get(`${at(ACCOUNT)}/senders/${P}99`), 409, 'no_yes');
    expect(enqueued).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('is given to the account’s own notice, which says the mailbox is theirs, and to no other', async () => {
    // A migration's notice does not say whose mailbox it is.
    refused(await request(app).put(`${at(ACCOUNT)}/consent`).send({ notice: CORRESPONDENT_NOTICE }), 409, 'wrong_notice');
    refused(await request(app).put(`${at(ACCOUNT)}/consent`).send({}), 400, 'invalid_request');
    expect(await rowsOfLists()).toEqual([]);
    expect(CORRESPONDENT_ACCOUNT_NOTICE).not.toBe(CORRESPONDENT_NOTICE);

    const res = await yes();
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    shapedAs('CorrespondentListView', res.body);
    expect(res.body.consent).toEqual({ at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/), notice: CORRESPONDENT_ACCOUNT_NOTICE });
    // The row hangs on the account, and on no migration.
    expect(await rowsOfLists()).toEqual([
      { anchor_id: ACCOUNT, mapping_id: null, connection_id: ACCOUNT, consented_by: JAN, notice: CORRESPONDENT_ACCOUNT_NOTICE },
    ]);
    // The same yes again moves nothing, and is recorded once, by the account's id.
    expect((await yes()).body.consent).toEqual(res.body.consent);
    const logged = await owner(`SELECT actor, detail FROM audit_log WHERE action = 'correspondent_list.consented'`);
    expect(logged).toEqual([{ actor: JAN, detail: { connectionId: ACCOUNT, notice: CORRESPONDENT_ACCOUNT_NOTICE } }]);
    expect((await request(app).get('/api/correspondents')).body.accounts).toContainEqual({
      accountId: ACCOUNT,
      mailbox: 'jan@old.example',
      consented: true,
    });
    expect(opened).toEqual([]);
  });
});

describe('its list is its yes’s member’s, and nobody else’s', () => {
  it('another member reads, uses, replaces and deletes nothing of it, whatever their role, and is not told of it', async () => {
    await aList();
    const [shop] = await sendersOf(at(ACCOUNT));
    expect(shop).toBeDefined();
    opened.length = 0;
    enqueued.length = 0;

    as(ELS, OURS, 'admin');
    for (const [verb, path, body] of DOORS(ACCOUNT, shop!.id)) refused(await press(verb, path, body), 403, 'list_is_somebody_elses');
    refused(await request(app).delete(at(ACCOUNT)), 403, 'list_is_somebody_elses');
    // The first door does not name it to her, and names what she can make her own.
    const hers = (await request(app).get('/api/correspondents')).body.accounts;
    expect(hers.map((a: { accountId: string }) => a.accountId)).toEqual([ELS_ACCOUNT, MOVING]);
    expect(JSON.stringify(hers)).not.toContain('jan@old.example');
    expect(opened).toEqual([]);
    expect(enqueued).toEqual([]);

    // And it is as Jan left it.
    as(JAN, OURS, 'owner');
    expect((await rowsOfLists()).map((row) => row.consented_by)).toEqual([JAN]);
    expect((await sendersOf(at(ACCOUNT))).length).toBeGreaterThan(0);
  });

  it('each member’s own account has its own list, and neither sees the other’s', async () => {
    await aList();
    as(ELS, OURS, 'admin');
    expect((await yes(ELS_ACCOUNT)).status).toBe(200);
    expect((await request(app).get(at(ELS_ACCOUNT))).body).toMatchObject({ of: 'account', accountId: ELS_ACCOUNT, senders: [] });
    as(JAN, OURS, 'owner');
    refused(await request(app).get(at(ELS_ACCOUNT)), 403, 'list_is_somebody_elses');
  });
});

describe('the reading, and one sender opened', () => {
  it('enqueues ids only, naming the account and no migration, on the account’s own lane', async () => {
    await yes();
    const res = await request(app).post(`${at(ACCOUNT)}/scan`);
    expect(res.status, JSON.stringify(res.body)).toBe(202);
    shapedAs('CorrespondentScan', res.body.scan);
    expect(res.body.scan).toMatchObject({ state: 'queued', foldersRead: 0, messagesRead: 0 });
    expect(enqueued).toHaveLength(1);
    expect(enqueued[0]!.taskId).toBe('run-correspondent-scan');
    expect(enqueued[0]!.payload).toEqual({ tenantId: OURS, accountId: ACCOUNT });
    expect(JSON.stringify(enqueued[0]!.options)).toContain(`correspondents:${ACCOUNT}`);
    // The door itself reads no mailbox: the job does.
    expect(opened).toEqual([]);
    // One at a time.
    refused(await request(app).post(`${at(ACCOUNT)}/scan`), 409, 'already_scanning');
    expect(enqueued).toHaveLength(1);
  });

  it('holds a row per sender that is a list or a machine, no link and no person, and opens one from the account’s own mailbox', async () => {
    await aList();
    const view = (await request(app).get(at(ACCOUNT))).body;
    shapedAs('CorrespondentListView', view);
    expect(view.scan).toMatchObject({ state: 'finished' });
    expect(view.senders.length).toBeGreaterThan(0);
    expect(JSON.stringify(view)).not.toMatch(/https?:|mailto:/);

    const shop = view.senders.find((sender: { kind: string }) => sender.kind === 'list');
    opened.length = 0;
    const detail = await request(app).get(`${at(ACCOUNT)}/senders/${shop.id}`);
    expect(detail.status, JSON.stringify(detail.body)).toBe(200);
    shapedAs('CorrespondentDetail', detail.body);
    // Read again from the ACCOUNT, never through a migration.
    expect(opened).toEqual([{ by: 'account', id: ACCOUNT }]);
    expect(detail.body.ways.length).toBeGreaterThan(0);
  });

  it('marks what the person did, and a new address only where one is confirmed', async () => {
    await aList();
    const [shop] = await sendersOf(at(ACCOUNT));
    const mark = (action: string) => request(app).post(`${at(ACCOUNT)}/senders/${shop!.id}/actions`).send({ action });
    expect((await mark('stopped')).body.mark).toBe('stopped');
    refused(await mark('moved'), 409, 'nothing_to_move');
    await owner(
      `INSERT INTO address_change (tenant_id, old_key, old_address, new_address, state, set_by, confirmed_by, confirmed_at)
       VALUES ($1, 'jan@old.example', 'jan@old.example', 'jan@new.example', 'confirmed', $2, $2, now())`,
      [OURS, JAN],
    );
    expect((await request(app).get(at(ACCOUNT))).body.address).toEqual({ changes: true, newAddress: 'jan@new.example' });
    expect((await mark('moved')).body.mark).toBe('moved');
    const logged = await owner(`SELECT detail FROM audit_log WHERE action = 'correspondent.marked' ORDER BY at`);
    expect(logged.map((row) => (row.detail as { connectionId?: string }).connectionId)).toEqual([ACCOUNT, ACCOUNT]);
    expect(JSON.stringify(logged)).not.toMatch(/shop\.example|example\.com/);
  });

  it('is deleted by its member with its yes, and nothing is read until a new one', async () => {
    await aList();
    const res = await request(app).delete(at(ACCOUNT));
    expect(res.status).toBe(200);
    shapedAs('CorrespondentListView', res.body);
    expect(res.body).toMatchObject({ of: 'account', consent: null, scan: null, senders: [] });
    expect(await rowsOfLists()).toEqual([]);
    expect((await owner('SELECT count(*)::int AS n FROM correspondent'))[0]!.n).toBe(0);
    refused(await request(app).post(`${at(ACCOUNT)}/scan`), 409, 'no_yes');
    const logged = await owner(`SELECT detail FROM audit_log WHERE action = 'correspondent_list.deleted'`);
    expect((logged[0]!.detail as { connectionId?: string }).connectionId).toBe(ACCOUNT);
    // Deleting a list that is not there changes nothing and answers the same.
    expect((await request(app).delete(at(ACCOUNT))).status).toBe(200);
  });
});

describe('it goes along into the migration its account is put into', () => {
  const ofTheMigration = `/api/correspondents/${JANS_NEW}`;

  it('is that migration’s from the first time its list is asked: the same senders, the same marks, the same yes', async () => {
    await aList(MOVING, 'jan3@old.example');
    const before = (await request(app).get(at(MOVING))).body;
    const shop = before.senders.find((sender: { kind: string }) => sender.kind === 'list');
    await request(app).post(`${at(MOVING)}/senders/${shop.id}/actions`).send({ action: 'stopped' });

    await putIntoAMigration(MOVING, JANS_NEW, 'jan3@old.example', `${P}41`);
    // The account has no list of its own any more: it says where it is.
    const moved = await request(app).get(at(MOVING));
    refused(moved, 409, 'in_a_migration');
    expect(moved.body.mappingId).toBe(JANS_NEW);

    const after = await request(app).get(ofTheMigration);
    expect(after.status, JSON.stringify(after.body)).toBe(200);
    shapedAs('CorrespondentListView', after.body);
    expect(after.body).toMatchObject({ of: 'migration', mappingId: JANS_NEW, accountId: null, mailbox: 'jan3@old.example' });
    // The same yes: its day did not move, and it still names the notice it was given to.
    expect(after.body.consent).toEqual(before.consent);
    expect(after.body.senders.map((sender: { id: string }) => sender.id).sort()).toEqual(
      before.senders.map((sender: { id: string }) => sender.id).sort(),
    );
    expect(after.body.senders.find((sender: { id: string }) => sender.id === shop.id).mark).toBe('stopped');
    // One row, and it hangs on the migration now.
    expect(await rowsOfLists()).toEqual([
      { anchor_id: JANS_NEW, mapping_id: JANS_NEW, connection_id: null, consented_by: JAN, notice: CORRESPONDENT_ACCOUNT_NOTICE },
    ]);
    // And it can be read on from there, through the migration.
    expect((await request(app).post(`${ofTheMigration}/scan`)).status).toBe(202);
    expect(enqueued.at(-1)!.payload).toEqual({ tenantId: OURS, mappingId: JANS_NEW });
  });

  it('is named once at the first door, under its migration, with its yes', async () => {
    await aList(MOVING, 'jan3@old.example');
    await putIntoAMigration(MOVING, JANS_NEW, 'jan3@old.example', `${P}41`);
    const overview = (await request(app).get('/api/correspondents')).body;
    expect(overview.mailboxes).toContainEqual({
      mappingId: JANS_NEW,
      mailbox: 'jan3@old.example',
      consented: true,
      cannotStart: null,
      accountId: MOVING,
    });
    expect(overview.accounts.map((a: { accountId: string }) => a.accountId)).not.toContain(MOVING);
  });

  it('somebody else’s list stays on the account, and is never the migration’s person’s to read', async () => {
    as(ELS, OURS, 'admin');
    await aList(MOVING, 'jan3@old.example');
    // The account goes into a migration that is with Jan.
    await putIntoAMigration(MOVING, JANS_NEW, 'jan3@old.example', `${P}41`);
    as(JAN, OURS, 'owner');
    const jans = await request(app).get(ofTheMigration);
    expect(jans.status).toBe(200);
    expect(jans.body).toMatchObject({ consent: null, scan: null, senders: [] });
    expect(await rowsOfLists()).toEqual([
      { anchor_id: MOVING, mapping_id: null, connection_id: MOVING, consented_by: ELS, notice: CORRESPONDENT_ACCOUNT_NOTICE },
    ]);
    // Els can still take her yes back, though the account is in a migration now.
    as(ELS, OURS, 'admin');
    expect((await request(app).delete(at(MOVING))).status).toBe(200);
    expect(await rowsOfLists()).toEqual([]);
  });

  it('does not move while it is being read, and no second list is made beside it', async () => {
    expect((await yes(MOVING)).status).toBe(200);
    expect((await request(app).post(`${at(MOVING)}/scan`)).status).toBe(202);
    await putIntoAMigration(MOVING, JANS_NEW, 'jan3@old.example', `${P}41`);

    // The migration's page has no list yet, and its yes waits for the reading.
    expect((await request(app).get(ofTheMigration)).body).toMatchObject({ consent: null, senders: [] });
    refused(await request(app).put(`${ofTheMigration}/consent`).send({ notice: CORRESPONDENT_NOTICE }), 409, 'already_scanning');
    expect((await rowsOfLists()).map((row) => row.anchor_id)).toEqual([MOVING]);

    // The reading goes on under the account's key, and ends; then the list moves.
    await scanCorrespondents({
      source: mailboxes.get(MOVING)!,
      store: ledgerScanStore(driver, OURS, MOVING),
      deadline: new Date(Date.now() + 60_000),
      ownAddress: ['jan3@old.example'],
    });
    const after = (await request(app).get(ofTheMigration)).body;
    expect(after.scan).toMatchObject({ state: 'finished' });
    expect(after.senders.length).toBeGreaterThan(0);
    expect((await rowsOfLists()).map((row) => [row.anchor_id, row.mapping_id])).toEqual([[JANS_NEW, JANS_NEW]]);
  });
});

describe('the API description names every door of an account', () => {
  it.each([
    '/api/correspondents/accounts/{accountId}',
    '/api/correspondents/accounts/{accountId}/consent',
    '/api/correspondents/accounts/{accountId}/scan',
    '/api/correspondents/accounts/{accountId}/senders/{correspondentId}',
    '/api/correspondents/accounts/{accountId}/senders/{correspondentId}/actions',
  ])('%s', (path) => {
    expect(SPEC.paths[path], `openapi.yaml has no ${path}`).toBeDefined();
  });
});
