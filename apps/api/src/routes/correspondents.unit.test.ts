// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE DOORS OF THE LIST OF WHO WRITES TO A MAILBOX, PRESSED (ADR-0056;
 * workplan 0188 §8.5, T5).
 *
 * The managed API's `/api/correspondents` over an in-process Postgres with
 * both migration chains, as `app_user`, with a seeded mailbox in memory where
 * the old provider would be:
 *
 *  - switched off (the default), the first door says so and every other door
 *    refuses `not_enabled`, having read and written nothing;
 *  - only the person signed in, for their own mailbox: an owner and an admin
 *    are refused another member's, a mailbox with nobody has no reader, and
 *    another organisation's is not found;
 *  - nothing is read before the yes, and a yes names the notice it was given
 *    to;
 *  - the scan's door enqueues ids only, one scan at a time, after the first
 *    copy, and on Free outside the Alpha once a day;
 *  - the list holds no link and no reference into the mailbox; a sender
 *    opened is read again from its last message, and offers a way only for a
 *    sender the old provider confirmed;
 *  - *I gave them my new address* only where the address changes;
 *  - deleting the list leaves nothing, and takes the yes back;
 *  - every answer has the shape `apps/api/docs/openapi.yaml` gives it, and
 *    every refusal its sentence in English and Dutch;
 *  - what is recorded names ids only.
 *
 * UUID family 01880006-…, unused elsewhere in the repo. Senders are invented.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { parse } from 'yaml';
import { pgliteDriver, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { CORRESPONDENT_NOTICE, type MailFolder } from '@openmig/shared';
import { ledgerScanStore, scanCorrespondents } from '@openmig/orchestration/correspondent-scan';
import {
  SeededMailbox,
  accountMail,
  everydayMail,
  newsletter,
  personalMail,
  seeded,
} from '@openmig/orchestration/__testing__/who-writes-fakes';

const P = '01880006-e29b-41d4-a716-4466554400';
const OURS = `${P}01`;
const THEIRS = `${P}02`;
const FREE = `${P}03`;
const CONN = `${P}10`;
const THEIR_CONN = `${P}11`;
const FREE_CONN = `${P}12`;
/** Jan's own mailbox, its first copy in. */
const JANS = `${P}31`;
/** Els's own mailbox: Jan is the organisation's owner, and it is still not his. */
const ELSS = `${P}32`;
/** A migration that is with nobody. */
const NOBODYS = `${P}33`;
/** Jan's calendar-only migration: no mail. */
const JANS_CALENDAR = `${P}34`;
/** Jan's second mailbox, whose first copy is still being made. */
const JANS_COPYING = `${P}35`;
/** Another organisation's. */
const THEIR_BOX = `${P}36`;
/** A Free organisation's own mailbox. */
const FREE_BOX = `${P}37`;
const JAN = 'sub-jan';
const ELS = 'sub-els';

let driver: LedgerDriver;
let caller: { tenantId?: string; userId?: string; userRole?: string } = {};
/** The old mailbox, by migration: what the doors and the scan read. */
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

// The old mailbox is a seeded one in memory: no door here reaches a provider.
const { opened } = vi.hoisted(() => ({ opened: [] as string[] }));
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    buildDomainDepsFromMapping: async (_pool: unknown, _tenantId: string, mappingId: string) => {
      opened.push(mappingId);
      const source = mailboxes.get(mappingId);
      if (source === undefined) throw new Error(`no seeded mailbox for ${mappingId}`);
      return { source, close: async () => {} };
    },
  };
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
const countOf = async (table: string, tenant = OURS): Promise<number> =>
  Number((await owner(`SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1`, [tenant]))[0]!.n);

type Schema = { properties?: Record<string, unknown>; required?: string[] };
const SPEC = parse(readFileSync(join(import.meta.dirname, '..', '..', 'docs', 'openapi.yaml'), 'utf8')) as {
  components: { schemas: Record<string, Schema> };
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
const JUNK: MailFolder = { path: 'Junk', specialUse: 'junk' };

function jansMailbox(): SeededMailbox {
  return new SeededMailbox([INBOX, JUNK])
    .put(
      'INBOX',
      newsletter(1, '2026-10-01T10:00:00Z'),
      personalMail(2, '2026-10-02T10:00:00Z'),
      accountMail(3, '2026-10-03T10:00:00Z'),
      newsletter(4, '2026-11-01T10:00:00Z'),
      // A club's mail the old provider did not confirm.
      seeded(5, '2026-11-02T10:00:00Z', {
        From: 'The Club <news@club.example>',
        'List-Id': '<members.club.example>',
        'List-Unsubscribe': '<https://club.example/leave>',
      }),
    )
    // A mailbox's everyday mail, stamped by its provider as all of it is.
    .put('INBOX', ...everydayMail(20))
    .put('Junk', newsletter(1, '2026-11-03T10:00:00Z', 'spam.example'));
}

/** What the worker's job does with a queued scan: the engine, over the ledger, as `app_user`. */
async function runTheQueuedScan(tenantId: string, mappingId: string): Promise<void> {
  await scanCorrespondents({
    source: mailboxes.get(mappingId)!,
    store: ledgerScanStore(driver, tenantId, mappingId),
    deadline: new Date(Date.now() + 60_000),
    ownAddress: ['jan@old.example'],
  });
}

async function seedMailbox(tenant: string, conn: string, mapping: string, address: string, domains: string[], copied: boolean) {
  const mailbox = mapping.replace(/-4466554400(\d\d)$/, '-4466554402$1');
  await owner(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address, external_id) VALUES ($1,$2,$3,'user',$4,$4)`, [
    mailbox,
    tenant,
    conn,
    address,
  ]);
  await owner(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [mapping, tenant, mailbox]);
  for (const domain of domains) {
    await owner('INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)', [tenant, mapping, domain]);
    await owner(`INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at) VALUES ($1,$2,$3,$4,$5)`, [
      tenant,
      mapping,
      domain,
      copied ? 'completed' : 'in_progress',
      copied ? new Date().toISOString() : null,
    ]);
  }
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await owner(`INSERT INTO tenant (id, name) VALUES ($1,'Ours'), ($2,'Theirs'), ($3,'Free')`, [OURS, THEIRS, FREE]);
  for (const [tenant, subject, role] of [
    [OURS, JAN, 'owner'],
    [OURS, ELS, 'admin'],
    [THEIRS, 'sub-them', 'owner'],
    [FREE, 'sub-free', 'owner'],
  ] as const) {
    await owner(`INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES ($1,$2,$3,$4,'active')`, [
      tenant,
      subject,
      `${subject}@example.org`,
      role,
    ]);
  }
  for (const [conn, tenant] of [
    [CONN, OURS],
    [THEIR_CONN, THEIRS],
    [FREE_CONN, FREE],
  ] as const) {
    await owner(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','old','{}'::jsonb,'connected')`,
      [conn, tenant],
    );
  }
  await seedMailbox(OURS, CONN, JANS, 'jan@old.example', ['email'], true);
  await seedMailbox(OURS, CONN, ELSS, 'els@old.example', ['email'], true);
  await seedMailbox(OURS, CONN, NOBODYS, 'kid@old.example', ['email'], true);
  await seedMailbox(OURS, CONN, JANS_CALENDAR, 'jan.cal@old.example', ['calendar'], true);
  await seedMailbox(OURS, CONN, JANS_COPYING, 'jan2@old.example', ['email'], false);
  await seedMailbox(THEIRS, THEIR_CONN, THEIR_BOX, 'them@old.example', ['email'], true);
  await seedMailbox(FREE, FREE_CONN, FREE_BOX, 'free@old.example', ['email'], true);

  const person = async (id: string, tenant: string, name: string, userId: string | null, mappings: string[]) => {
    await owner('INSERT INTO person (id, tenant_id, display_name, user_id) VALUES ($1,$2,$3,$4)', [id, tenant, name, userId]);
    for (const mapping of mappings) {
      await owner('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [mapping, id, tenant]);
    }
  };
  await person(`${P}41`, OURS, 'Jan', JAN, [JANS, JANS_CALENDAR, JANS_COPYING]);
  await person(`${P}42`, OURS, 'Els', ELS, [ELSS]);
  await person(`${P}43`, THEIRS, 'Them', 'sub-them', [THEIR_BOX]);
  await person(`${P}44`, FREE, 'Free', 'sub-free', [FREE_BOX]);
}, 120_000);

afterAll(async () => {
  delete process.env.OWNPACE_WHO_WRITES;
  delete process.env.OWNPACE_STAGE;
  await driver?.end();
});

beforeEach(async () => {
  enqueued.length = 0;
  opened.length = 0;
  process.env.OWNPACE_WHO_WRITES = 'true';
  // The Alpha, as live runs it: no wait on Free. The pace's own case says otherwise.
  process.env.OWNPACE_STAGE = 'alpha';
  mailboxes.clear();
  mailboxes.set(JANS, jansMailbox());
  mailboxes.set(FREE_BOX, jansMailbox());
  await owner('DELETE FROM correspondent_list');
  await owner('DELETE FROM address_change');
  await owner('DELETE FROM audit_log');
  as(JAN, OURS, 'owner');
});

const DOORS = (mapping: string, sender = `${P}99`) =>
  [
    ['get', `/api/correspondents/${mapping}`, undefined],
    ['put', `/api/correspondents/${mapping}/consent`, { notice: CORRESPONDENT_NOTICE }],
    ['post', `/api/correspondents/${mapping}/scan`, undefined],
    ['get', `/api/correspondents/${mapping}/senders/${sender}`, undefined],
    ['post', `/api/correspondents/${mapping}/senders/${sender}/actions`, { action: 'stopped' }],
    ['delete', `/api/correspondents/${mapping}`, undefined],
  ] as const;

const press = (verb: 'get' | 'put' | 'post' | 'delete', path: string, body?: Record<string, unknown>) =>
  body === undefined ? request(app)[verb](path) : request(app)[verb](path).send(body);

const yes = (mapping = JANS) => request(app).put(`/api/correspondents/${mapping}/consent`).send({ notice: CORRESPONDENT_NOTICE });

/** A yes, a scan pressed, and the scan run as the worker would. */
async function aList(mapping = JANS, tenant = OURS): Promise<void> {
  expect((await yes(mapping)).status).toBe(200);
  expect((await request(app).post(`/api/correspondents/${mapping}/scan`)).status).toBe(202);
  await runTheQueuedScan(tenant, mapping);
}

describe('signed out', () => {
  it('answers 401 at every door', async () => {
    caller = {};
    expect((await request(app).get('/api/correspondents')).status).toBe(401);
    for (const [verb, path, body] of DOORS(JANS)) expect((await press(verb, path, body)).status, path).toBe(401);
  });
});

describe('switched off, as every deployment is until it says otherwise', () => {
  beforeEach(() => {
    delete process.env.OWNPACE_WHO_WRITES;
  });

  it('the first door says so, and names no mailbox', async () => {
    const res = await request(app).get('/api/correspondents');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ enabled: false, mailboxes: [], accounts: [] });
    shapedAs('CorrespondentOverview', res.body);
  });

  it.each(['', 'TRUE', '1', 'yes'])('every other door refuses not_enabled for %j, and reads, writes and starts nothing', async (value) => {
    process.env.OWNPACE_WHO_WRITES = value;
    // Every door but the one that takes a yes back, which is never switched off.
    for (const [verb, path, body] of DOORS(JANS).filter(([door]) => door !== 'delete')) {
      refused(await press(verb, path, body), 409, 'not_enabled');
    }
    expect(await countOf('correspondent_list')).toBe(0);
    expect(enqueued).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('a yes given while it was on can still be taken back, and nothing is shown or read for it', async () => {
    process.env.OWNPACE_WHO_WRITES = 'true';
    await aList();
    expect(await countOf('correspondent')).toBeGreaterThan(0);
    opened.length = 0;
    process.env.OWNPACE_WHO_WRITES = '';
    refused(await request(app).get(`/api/correspondents/${JANS}`), 409, 'not_enabled');
    const res = await request(app).delete(`/api/correspondents/${JANS}`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({ consent: null, scan: null, senders: [] });
    for (const table of ['correspondent_list', 'correspondent', 'correspondent_action']) expect(await countOf(table), table).toBe(0);
    expect(opened).toEqual([]);
  });
});

describe('only the person signed in, for their own mailbox', () => {
  it('the first door lists the member’s own mailboxes that hold mail, and nobody else’s', async () => {
    const res = await request(app).get('/api/correspondents');
    expect(res.status).toBe(200);
    shapedAs('CorrespondentOverview', res.body);
    expect(res.body).toEqual({
      enabled: true,
      mailboxes: [
        // Each with the account its mail is read from: the Accounts page leads from that row to this list.
        { mappingId: JANS, mailbox: 'jan@old.example', consented: false, cannotStart: null, accountId: CONN },
        // Its first copy is still being made, and a list can be made for it all the same.
        { mappingId: JANS_COPYING, mailbox: 'jan2@old.example', consented: false, cannotStart: null, accountId: CONN },
      ],
      // A list from an account has a switch of its own, which is off (0188 §12).
      accounts: [],
    });
    as(ELS, OURS, 'admin');
    expect((await request(app).get('/api/correspondents')).body.mailboxes).toEqual([
      { mappingId: ELSS, mailbox: 'els@old.example', consented: false, cannotStart: null, accountId: CONN },
    ]);
  });

  it('an owner is refused another member’s mailbox at every door, and so is an admin', async () => {
    // Jan owns the organisation. Els's mailbox is still not his.
    for (const [verb, path, body] of DOORS(ELSS)) refused(await press(verb, path, body), 403, 'not_your_mailbox');
    as(ELS, OURS, 'admin');
    for (const [verb, path, body] of DOORS(JANS)) refused(await press(verb, path, body), 403, 'not_your_mailbox');
    expect(await countOf('correspondent_list')).toBe(0);
    expect(enqueued).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('a mailbox that is with nobody has no reader at all', async () => {
    for (const [verb, path, body] of DOORS(NOBODYS)) refused(await press(verb, path, body), 403, 'not_your_mailbox');
    as(ELS, OURS, 'admin');
    for (const [verb, path, body] of DOORS(NOBODYS)) refused(await press(verb, path, body), 403, 'not_your_mailbox');
  });

  it('another organisation’s mailbox is not found, and an id that is no UUID names nothing', async () => {
    for (const [verb, path, body] of DOORS(THEIR_BOX)) refused(await press(verb, path, body), 404, 'mailbox_not_found');
    refused(await request(app).get('/api/correspondents/not-an-id'), 404, 'mailbox_not_found');
    await yes();
    refused(await request(app).get(`/api/correspondents/${JANS}/senders/not-an-id`), 404, 'sender_not_found');
  });

  it('a migration that copies no mail has no mailbox to list', async () => {
    for (const [verb, path, body] of DOORS(JANS_CALENDAR).filter(([door]) => door !== 'delete')) {
      refused(await press(verb, path, body), 409, 'no_mail_here');
    }
    // Taking a yes back is not refused for what a migration copies today.
    expect((await request(app).delete(`/api/correspondents/${JANS_CALENDAR}`)).status).toBe(200);
  });

  describe('a mailbox that became somebody else’s after its list was made', () => {
    /** The migration is given to another person of the organisation, as the people's own doors do it. */
    const giveTo = (person: string, mapping = JANS) =>
      owner('UPDATE person_migration SET person_id = $1 WHERE mapping_id = $2', [person, mapping]);
    afterEach(() => giveTo(`${P}41`));

    it('shows its new person nothing of the earlier one’s list, and reads nothing for them under that yes', async () => {
      await aList();
      const jans = (await request(app).get(`/api/correspondents/${JANS}`)).body.senders as Array<{ id: string }>;
      expect(jans.length).toBeGreaterThan(0);
      await giveTo(`${P}42`);
      as(ELS, OURS, 'admin');
      opened.length = 0;
      enqueued.length = 0;

      const view = await request(app).get(`/api/correspondents/${JANS}`);
      expect(view.status).toBe(200);
      expect(view.body).toMatchObject({ consent: null, scan: null, senders: [] });
      expect(JSON.stringify(view.body)).not.toMatch(/shop\.example|bank\.example|club\.example/);
      expect((await request(app).get('/api/correspondents')).body.mailboxes).toContainEqual({
        mappingId: JANS,
        mailbox: 'jan@old.example',
        consented: false,
        cannotStart: null,
        accountId: CONN,
      });
      refused(await request(app).post(`/api/correspondents/${JANS}/scan`), 409, 'no_yes');
      refused(await request(app).get(`/api/correspondents/${JANS}/senders/${jans[0]!.id}`), 409, 'no_yes');
      refused(await request(app).post(`/api/correspondents/${JANS}/senders/${jans[0]!.id}/actions`).send({ action: 'stopped' }), 409, 'no_yes');
      expect(opened).toEqual([]);
      expect(enqueued).toEqual([]);
      // The earlier person's rows are untouched by all of that.
      expect(await countOf('correspondent')).toBe(jans.length);
      expect(await countOf('correspondent_action')).toBe(0);
    });

    it('deletes the earlier one’s list when the new person says their own yes', async () => {
      await aList();
      await giveTo(`${P}42`);
      as(ELS, OURS, 'admin');
      const res = await yes();
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(res.body.senders).toEqual([]);
      expect(await owner('SELECT consented_by FROM correspondent_list WHERE anchor_id = $1', [JANS])).toEqual([{ consented_by: ELS }]);
      expect(await countOf('correspondent')).toBe(0);
    });

    it('lets whoever gave the yes take it back, and the mailbox’s person of today remove it, and nobody else', async () => {
      await aList();
      await giveTo(`${P}42`);
      // Jan gave the yes, and the mailbox is no longer his: he opens nothing, and can still delete.
      refused(await request(app).get(`/api/correspondents/${JANS}`), 403, 'not_your_mailbox');
      const res = await request(app).delete(`/api/correspondents/${JANS}`);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(await countOf('correspondent_list')).toBe(0);

      // A list of Els's own, on what is her mailbox now: Jan, the organisation's owner, cannot delete it.
      as(ELS, OURS, 'admin');
      expect((await yes()).status).toBe(200);
      as(JAN, OURS, 'owner');
      refused(await request(app).delete(`/api/correspondents/${JANS}`), 403, 'not_your_mailbox');
      expect(await countOf('correspondent_list')).toBe(1);
      // And back with Jan, he removes the list she left on it, without ever seeing it.
      await giveTo(`${P}41`);
      expect((await request(app).get(`/api/correspondents/${JANS}`)).body).toMatchObject({ consent: null, senders: [] });
      expect((await request(app).delete(`/api/correspondents/${JANS}`)).status).toBe(200);
      expect(await countOf('correspondent_list')).toBe(0);
    });
  });
});

describe('the yes comes first', () => {
  it('before it, the list says nothing was read, and no scan starts', async () => {
    const res = await request(app).get(`/api/correspondents/${JANS}`);
    expect(res.status).toBe(200);
    shapedAs('CorrespondentListView', res.body);
    expect(res.body).toEqual({
      of: 'migration',
      mappingId: JANS,
      accountId: null,
      mailbox: 'jan@old.example',
      notice: CORRESPONDENT_NOTICE,
      consent: null,
      scan: null,
      cannotStart: null,
      address: { changes: false },
      senders: [],
    });
    refused(await request(app).post(`/api/correspondents/${JANS}/scan`), 409, 'no_yes');
    refused(await request(app).get(`/api/correspondents/${JANS}/senders/${P}99`), 409, 'no_yes');
    expect(enqueued).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('a yes names the notice it was given to, and no other', async () => {
    refused(await request(app).put(`/api/correspondents/${JANS}/consent`).send({}), 400, 'invalid_request');
    refused(await request(app).put(`/api/correspondents/${JANS}/consent`).send({ notice: 42 }), 400, 'invalid_request');
    refused(await request(app).put(`/api/correspondents/${JANS}/consent`).send({ notice: '2026-01-01' }), 409, 'wrong_notice');
    expect(await countOf('correspondent_list')).toBe(0);

    const res = await yes();
    expect(res.status).toBe(200);
    shapedAs('CorrespondentListView', res.body);
    expect(res.body.consent).toEqual({ at: expect.any(String), notice: CORRESPONDENT_NOTICE });
    expect(res.body.scan).toBeNull();
    // Said by the member, and it read nothing by itself.
    expect(await owner('SELECT consented_by, notice FROM correspondent_list')).toEqual([{ consented_by: JAN, notice: CORRESPONDENT_NOTICE }]);
    expect(opened).toEqual([]);
    expect(enqueued).toEqual([]);

    // The same yes again moves nothing, and is recorded once.
    const again = await yes();
    expect(again.body.consent).toEqual(res.body.consent);
    expect((await owner(`SELECT count(*)::int AS n FROM audit_log WHERE action = 'correspondent_list.consented'`))[0]!.n).toBe(1);
  });
});

describe('the scan, started by a person', () => {
  it('enqueues ids only, on the mailbox’s own lane', async () => {
    await yes();
    const res = await request(app).post(`/api/correspondents/${JANS}/scan`);
    expect(res.status, JSON.stringify(res.body)).toBe(202);
    expect(res.body.started).toBe(true);
    shapedAs('CorrespondentScan', res.body.scan);
    expect(res.body.scan).toMatchObject({ state: 'queued', foldersRead: 0, messagesRead: 0, stoppedBecause: null });
    expect(enqueued).toHaveLength(1);
    expect(enqueued[0]!.taskId).toBe('run-correspondent-scan');
    expect(enqueued[0]!.payload).toEqual({ tenantId: OURS, mappingId: JANS });
    expect(JSON.stringify(enqueued[0]!.options)).toContain(`correspondents:${JANS}`);
    // The door itself reads no mailbox: the job does.
    expect(opened).toEqual([]);
  });

  it('is one at a time: a second press finds the first under way', async () => {
    await yes();
    expect((await request(app).post(`/api/correspondents/${JANS}/scan`)).status).toBe(202);
    refused(await request(app).post(`/api/correspondents/${JANS}/scan`), 409, 'already_scanning');
    expect(enqueued).toHaveLength(1);
  });

  /**
   * IT DOES NOT WAIT FOR THE FIRST COPY OF THE MAILBOX'S MAIL. Until
   * 2026-12-26 this door refused `first_copy_not_done` while that copy was
   * being made, so that a reading never competed with it. The owner's first
   * reading on the OTA stack met that refusal, and asked: *"Why can it not
   * read it before a migration?? Maybe one likes to cleanup first?"* So a
   * mailbox whose mail is still being copied is read like any other: the
   * list's answer names nothing it waits for, the yes is taken, and the
   * press starts the reading.
   */
  it('starts a reading of a mailbox whose first copy of mail is still being made', async () => {
    mailboxes.set(JANS_COPYING, jansMailbox());
    const before = await request(app).get(`/api/correspondents/${JANS_COPYING}`);
    shapedAs('CorrespondentListView', before.body);
    expect(before.body).toMatchObject({ consent: null, cannotStart: null });
    await yes(JANS_COPYING);
    const res = await request(app).post(`/api/correspondents/${JANS_COPYING}/scan`);
    expect(res.status, JSON.stringify(res.body)).toBe(202);
    expect(res.body.scan).toMatchObject({ state: 'queued' });
    expect(enqueued).toHaveLength(1);
    expect(enqueued[0]!.payload).toEqual({ tenantId: OURS, mappingId: JANS_COPYING });
  });

  /**
   * NO LIST IS MADE ONCE ITS 90 DAYS ARE OVER. A list is deleted at the
   * latest 90 days after its mailbox's mail migration finished (0188 §10 D7;
   * the privacy policy's §4.7), by the nightly clean-up. Until 2026-12-26
   * the doors did not ask: a yes given on day 100 made a list that was kept
   * past its term until the next night, and then gone under the person's
   * hands. Now the answer says beforehand that the term is over, no yes is
   * taken, and a list in its last hours starts no new reading.
   */
  describe('the 90 days after the mail migration finished', () => {
    const DAY = 86_400_000;
    const mailFinished = (mapping: string, daysAgo: number | null, state = 'done') =>
      owner(`INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, ended_at) VALUES ($1,$2,'email',$3,$4)`, [
        OURS,
        mapping,
        state,
        daysAgo === null ? null : new Date(Date.now() - daysAgo * DAY).toISOString(),
      ]);
    afterEach(() => owner('DELETE FROM path_lifecycle'));

    it('takes no yes once they are over, says so beforehand, and writes nothing', async () => {
      await mailFinished(JANS, 91);
      const view = await request(app).get(`/api/correspondents/${JANS}`);
      shapedAs('CorrespondentListView', view.body);
      expect(view.body).toMatchObject({ consent: null, cannotStart: 'term_over' });
      const overview = await request(app).get('/api/correspondents');
      shapedAs('CorrespondentOverview', overview.body);
      expect(overview.body.mailboxes).toContainEqual({
        mappingId: JANS,
        mailbox: 'jan@old.example',
        consented: false,
        cannotStart: 'term_over',
        accountId: CONN,
      });

      refused(await request(app).put(`/api/correspondents/${JANS}/consent`).send({ notice: CORRESPONDENT_NOTICE }), 409, 'term_over');
      expect((await request(app).get(`/api/correspondents/${JANS}`)).body.consent).toBeNull();
      expect((await owner('SELECT count(*)::int AS n FROM correspondent_list'))[0]?.n).toBe(0);
      expect(enqueued).toEqual([]);
    });

    it('starts no new reading of a list in its last hours, which can still be read and deleted', async () => {
      await yes();
      await mailFinished(JANS, 91);
      refused(await request(app).post(`/api/correspondents/${JANS}/scan`), 409, 'term_over');
      expect(enqueued).toEqual([]);
      const view = await request(app).get(`/api/correspondents/${JANS}`);
      expect(view.body.consent).not.toBeNull();
      expect(view.body.cannotStart).toBe('term_over');
      expect((await request(app).delete(`/api/correspondents/${JANS}`)).status).toBe(200);
    });

    it('counts from the day the mail migration finished, and not before it has', async () => {
      // 89 days ago: still inside the term.
      await mailFinished(JANS, 89);
      expect((await request(app).get(`/api/correspondents/${JANS}`)).body.cannotStart).toBeNull();
      await yes();
      expect((await request(app).post(`/api/correspondents/${JANS}/scan`)).status).toBe(202);
      // A migration that is kept copying has not finished: its term has not begun.
      await owner('DELETE FROM path_lifecycle');
      await owner('DELETE FROM correspondent_list');
      await mailFinished(JANS, null, 'continuous');
      expect((await request(app).get(`/api/correspondents/${JANS}`)).body.cannotStart).toBeNull();
      expect((await request(app).put(`/api/correspondents/${JANS}/consent`).send({ notice: CORRESPONDENT_NOTICE })).status).toBe(200);
    });
  });

  it('on Free outside the Alpha, follows the pace of a pass: once a day', async () => {
    as('sub-free', FREE, 'owner');
    process.env.OWNPACE_STAGE = 'beta';
    await yes(FREE_BOX);
    expect((await request(app).post(`/api/correspondents/${FREE_BOX}/scan`)).status).toBe(202);
    await runTheQueuedScan(FREE, FREE_BOX);
    const res = await request(app).post(`/api/correspondents/${FREE_BOX}/scan`);
    refused(res, 409, 'scan_pace');
    const next = Date.parse(res.body.nextScanAt);
    expect(next - Date.now()).toBeGreaterThan(23 * 3_600_000);
    expect(next - Date.now()).toBeLessThanOrEqual(24 * 3_600_000);
    expect(enqueued).toHaveLength(1);
    // During the Alpha there is no wait.
    process.env.OWNPACE_STAGE = 'alpha';
    expect((await request(app).post(`/api/correspondents/${FREE_BOX}/scan`)).status).toBe(202);
  });

  /**
   * THE PACE COUNTS READINGS THAT CAME TO THEIR END (the workers' fit review,
   * 2026-12-26). It was counted from every press, so a reading that stopped
   * short on Free (its time, a hold, a refusal, a fault of ours) left half a
   * list and a door that refused *Go on* for a day.
   */
  it.each(['time', 'held', 'interrupted', 'source_refused', 'access_ended', 'failed'])(
    'on Free outside the Alpha, a reading that stopped short (%s) may be gone on with at once',
    async (because) => {
      as('sub-free', FREE, 'owner');
      process.env.OWNPACE_STAGE = 'beta';
      await yes(FREE_BOX);
      expect((await request(app).post(`/api/correspondents/${FREE_BOX}/scan`)).status).toBe(202);
      await owner(
        `UPDATE correspondent_list SET scan_state = 'stopped', stopped_because = $3, scan_ended_at = now() WHERE tenant_id = $1 AND anchor_id = $2`,
        [FREE, FREE_BOX, because],
      );
      expect((await request(app).post(`/api/correspondents/${FREE_BOX}/scan`)).status).toBe(202);
      expect(enqueued).toHaveLength(2);
      // Read to its end, the pace holds again.
      await runTheQueuedScan(FREE, FREE_BOX);
      refused(await request(app).post(`/api/correspondents/${FREE_BOX}/scan`), 409, 'scan_pace');
    },
  );

  it('whose enqueue failed leaves no scan under way on the row', async () => {
    await yes();
    const { PgBossProducer } = (await import('@openmig/scheduler/pg-boss')) as unknown as {
      PgBossProducer: { prototype: { enqueue: (...asked: unknown[]) => Promise<unknown> } };
    };
    const real = PgBossProducer.prototype.enqueue;
    PgBossProducer.prototype.enqueue = async () => {
      throw new Error('the queue could not be reached');
    };
    try {
      const res = await request(app).post(`/api/correspondents/${JANS}/scan`);
      expect(res.status).toBe(500);
      expect(JSON.stringify(res.body)).not.toContain('the queue could not be reached');
    } finally {
      PgBossProducer.prototype.enqueue = real;
    }
    const list = (await request(app).get(`/api/correspondents/${JANS}`)).body;
    expect(list.scan).toMatchObject({ state: 'stopped', stoppedBecause: 'failed' });
    // And the next press starts one.
    expect((await request(app).post(`/api/correspondents/${JANS}/scan`)).status).toBe(202);
  });
});

describe('the list', () => {
  it('holds a row per sender that is a list or a machine, and no link, no reference and no person', async () => {
    await aList();
    const res = await request(app).get(`/api/correspondents/${JANS}`);
    expect(res.status).toBe(200);
    shapedAs('CorrespondentListView', res.body);
    expect(res.body.scan).toMatchObject({ state: 'finished', foldersTotal: 1, foldersRead: 1, messagesRead: 25, stoppedBecause: null });
    expect(res.body.scan.periodFrom).toEqual(expect.any(String));
    const senders = res.body.senders as Array<Record<string, unknown>>;
    for (const sender of senders) shapedAs('CorrespondentRow', sender);
    expect(senders.map((s) => [s.kind, s.name, s.domain, s.messages, s.confirmed])).toEqual([
      ['list', 'The Club', 'club.example', 1, false],
      ['list', 'Shop News', 'shop.example', 2, true],
      ['automated', 'Bank', 'bank.example', 1, true],
    ]);
    expect(senders[1]).toMatchObject({
      howOften: 'few',
      offers: { link: true, mail: true, oneClick: true },
      mark: null,
      firstSeenAt: '2026-10-01T10:00:00.000Z',
      lastSeenAt: '2026-11-01T10:00:00.000Z',
    });
    const said = JSON.stringify(res.body);
    // No link, no reference into the mailbox, nothing of Junk, and no person who simply wrote.
    expect(said).not.toMatch(/https?:|mailto:|seeded:|spam\.example|family\.example|Jan </);
  });

  it('says which of the two it is: the address changes, or it stays', async () => {
    await aList();
    expect((await request(app).get(`/api/correspondents/${JANS}`)).body.address).toEqual({ changes: false });
    await owner(
      `INSERT INTO address_change (tenant_id, old_key, old_address, new_address, state, set_by, confirmed_by, confirmed_at)
       VALUES ($1, 'jan@old.example', 'jan@old.example', 'jan@new.example', 'proposed', $2, NULL, NULL)`,
      [OURS, JAN],
    );
    // A proposed row changes nothing yet.
    expect((await request(app).get(`/api/correspondents/${JANS}`)).body.address).toEqual({ changes: false });
    await owner(`UPDATE address_change SET state = 'confirmed', confirmed_by = $1, confirmed_at = now()`, [JAN]);
    expect((await request(app).get(`/api/correspondents/${JANS}`)).body.address).toEqual({ changes: true, newAddress: 'jan@new.example' });
  });
});

describe('a mailbox whose provider stamps nothing', () => {
  it('offers no way for a sender whose own line says it was confirmed, and says why', async () => {
    // No line of the provider's own on its mail, so the topmost such line on a
    // message is the one its sender wrote. Thirty of them say the bank passed.
    const forged = (uid: number) =>
      seeded(uid, new Date(Date.parse('2026-10-01T10:00:00Z') + uid * 3_600_000).toISOString(), {
        From: 'Bank <service@bank.example>',
        'List-Id': '<statements.bank.example>',
        'List-Unsubscribe': '<https://evil.example/u>',
        'Authentication-Results': 'mx.bank.example; dkim=pass header.d=bank.example; dmarc=pass header.from=bank.example',
      });
    const plain = (uid: number) => seeded(uid, '2026-10-02T10:00:00Z', { From: 'Jan <jan@family.example>', Subject: `Hello ${uid}` });
    mailboxes.set(
      JANS,
      new SeededMailbox([INBOX]).put(
        'INBOX',
        ...Array.from({ length: 30 }, (_, i) => forged(i + 1)),
        ...Array.from({ length: 70 }, (_, i) => plain(100 + i)),
      ),
    );
    await aList();
    const list = (await request(app).get(`/api/correspondents/${JANS}`)).body;
    const bank = (list.senders as Array<{ id: string; domain: string; confirmed: boolean; messages: number }>).find(
      (s) => s.domain === 'bank.example',
    )!;
    expect(bank).toMatchObject({ messages: 30, confirmed: false });
    const res = await request(app).get(`/api/correspondents/${JANS}/senders/${bank.id}`);
    expect(res.status).toBe(200);
    expect(res.body.ways).toEqual([]);
    expect(res.body.withheld).toBe('not_confirmed');
    expect(JSON.stringify(res.body)).not.toContain('evil.example');
  });
});

describe('one sender, opened', () => {
  const senderOf = async (domain: string): Promise<string> => {
    const list = (await request(app).get(`/api/correspondents/${JANS}`)).body;
    return (list.senders as Array<{ id: string; domain: string }>).find((s) => s.domain === domain)!.id;
  };

  it('reads its last message again, and offers a link with its host and a draft to send, and sends nothing', async () => {
    await aList();
    opened.length = 0;
    const res = await request(app).get(`/api/correspondents/${JANS}/senders/${await senderOf('shop.example')}`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    shapedAs('CorrespondentDetail', res.body);
    expect(res.body.withheld).toBeNull();
    expect(res.body.ways).toEqual([
      { kind: 'link', url: 'https://shop.example/u/4', host: 'shop.example' },
      { kind: 'mail', href: 'mailto:leave@shop.example?subject=unsubscribe', address: 'leave@shop.example', subject: 'unsubscribe' },
    ]);
    // One reading of one message, by its reference, and nothing queued.
    expect(opened).toEqual([JANS]);
    expect(mailboxes.get(JANS)!.readAgain).toEqual(['seeded:1:4:INBOX']);
    expect(enqueued).toHaveLength(1);
    // What was read is not kept: the row still holds no link.
    expect(JSON.stringify(await owner('SELECT c::text AS row FROM correspondent c'))).not.toMatch(/https?:|mailto:/);
  });

  it('offers nothing for a sender the old provider did not confirm, and says why', async () => {
    await aList();
    const res = await request(app).get(`/api/correspondents/${JANS}/senders/${await senderOf('club.example')}`);
    expect(res.status).toBe(200);
    expect(res.body.ways).toEqual([]);
    expect(res.body.withheld).toBe('not_confirmed');
  });

  it('says when its last message is no longer where it was', async () => {
    await aList();
    const shop = await senderOf('shop.example');
    mailboxes.get(JANS)!.remove('INBOX', 4);
    const res = await request(app).get(`/api/correspondents/${JANS}/senders/${shop}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ways: [], withheld: 'message_gone' });
  });

  it('answers a mailbox that could not be read in our own words, never the provider’s', async () => {
    await aList();
    const shop = await senderOf('shop.example');
    const source = mailboxes.get(JANS)!;
    source.readHeaderLinesOf = async () => {
      throw new Error('NO [AUTHENTICATIONFAILED] Invalid credentials for jan@old.example');
    };
    const res = await request(app).get(`/api/correspondents/${JANS}/senders/${shop}`);
    refused(res, 409, 'mailbox_not_readable');
    expect(JSON.stringify(res.body)).not.toMatch(/AUTHENTICATIONFAILED|Invalid credentials|jan@old/);
  });

  it('is not found for a sender of another mailbox’s list', async () => {
    await aList();
    refused(await request(app).get(`/api/correspondents/${JANS}/senders/${P}99`), 404, 'sender_not_found');
  });
});

describe('what the person marks', () => {
  const firstSender = async (): Promise<string> =>
    ((await request(app).get(`/api/correspondents/${JANS}`)).body.senders as Array<{ id: string }>)[1]!.id;
  const mark = (sender: string, action: unknown) =>
    request(app).post(`/api/correspondents/${JANS}/senders/${sender}/actions`).send({ action });

  it('is the person’s own word, the newest being the sender’s state', async () => {
    await aList();
    const shop = await firstSender();
    const stopped = await mark(shop, 'stopped');
    expect(stopped.status).toBe(200);
    shapedAs('CorrespondentRow', stopped.body);
    expect(stopped.body).toMatchObject({ id: shop, mark: 'stopped', markedAt: expect.any(String) });
    expect((await mark(shop, 'kept')).body.mark).toBe('kept');
    expect((await mark(shop, 'cleared')).body).toMatchObject({ mark: null, markedAt: null });
    refused(await mark(shop, 'unsubscribe-for-me'), 400, 'invalid_request');
    refused(await mark(shop, undefined), 400, 'invalid_request');
    refused(await mark(`${P}99`, 'stopped'), 404, 'sender_not_found');
    // Marking reads no mailbox and starts nothing.
    expect(opened).toEqual([]);
    expect(enqueued).toHaveLength(1);
  });

  it('offers *I gave them my new address* only where the address changes', async () => {
    await aList();
    const shop = await firstSender();
    refused(await mark(shop, 'moved'), 409, 'nothing_to_move');
    await owner(
      `INSERT INTO address_change (tenant_id, old_key, old_address, new_address, state, set_by, confirmed_by, confirmed_at)
       VALUES ($1, 'jan@old.example', 'jan@old.example', 'jan@new.example', 'confirmed', $2, $2, now())`,
      [OURS, JAN],
    );
    expect((await mark(shop, 'moved')).body.mark).toBe('moved');
  });
});

describe('deleting the list', () => {
  it('leaves nothing and takes the yes back, so nothing is read until a new yes', async () => {
    await aList();
    const shop = ((await request(app).get(`/api/correspondents/${JANS}`)).body.senders as Array<{ id: string }>)[0]!.id;
    await request(app).post(`/api/correspondents/${JANS}/senders/${shop}/actions`).send({ action: 'stopped' });

    const res = await request(app).delete(`/api/correspondents/${JANS}`);
    expect(res.status).toBe(200);
    shapedAs('CorrespondentListView', res.body);
    expect(res.body).toMatchObject({ consent: null, scan: null, senders: [] });
    for (const table of ['correspondent_list', 'correspondent', 'correspondent_action']) expect(await countOf(table), table).toBe(0);
    refused(await request(app).post(`/api/correspondents/${JANS}/scan`), 409, 'no_yes');
    // Deleting what is not there changes nothing and answers the same.
    expect((await request(app).delete(`/api/correspondents/${JANS}`)).body).toMatchObject({ consent: null, senders: [] });
    expect((await owner(`SELECT count(*)::int AS n FROM audit_log WHERE action = 'correspondent_list.deleted'`))[0]!.n).toBe(1);
  });
});

describe('what is recorded', () => {
  it('names ids only: never a sender, a domain, an address or a folder', async () => {
    await aList();
    const senders = (await request(app).get(`/api/correspondents/${JANS}`)).body.senders as Array<{ id: string }>;
    await request(app).post(`/api/correspondents/${JANS}/senders/${senders[0]!.id}/actions`).send({ action: 'stopped' });
    await request(app).delete(`/api/correspondents/${JANS}`);
    const logged = await owner('SELECT actor, action, entity, detail FROM audit_log ORDER BY at');
    expect(logged.map((row) => row.action)).toEqual([
      'correspondent_list.consented',
      'correspondent_list.scan_started',
      'correspondent.marked',
      'correspondent_list.deleted',
    ]);
    for (const row of logged) expect(row.actor).toBe(JAN);
    const text = JSON.stringify(logged);
    expect(text).not.toMatch(/shop\.example|club\.example|bank\.example|Shop News|The Club|old\.example|INBOX/);
    expect(text).toContain(JANS);
    expect(text).toContain(senders[0]!.id);
  });
});
