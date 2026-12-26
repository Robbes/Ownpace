// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE LIST OF WHO WRITES TO A MAILBOX, ON THE APPLIANCE (ADR-0056, proposed;
 * workplan 0188 §7, T4, T5).
 *
 * `handleCorrespondents` over PGlite with the appliance's own chain, as
 * `app_user`, with a seeded mailbox in memory where the old provider would be,
 * and the real appliance booted once for the wiring:
 *
 *  - switched off (the default), the first door says so and every other door
 *    refuses `not_enabled`, having read and written nothing;
 *  - switched on, the list is there for every mailbox set up here that copies
 *    mail, each behind its own yes, and nothing is read before that yes;
 *  - a migration is named by its configuration's id in the path and by its
 *    stored row's id in the ledger;
 *  - the scan runs on the appliance's scheduler under an id of its own, one at
 *    a time, after the first copy, and ends on the list's row whatever
 *    happens, a mailbox that could not be opened included;
 *  - the answers have the shapes `apps/api/docs/openapi.yaml` gives the
 *    managed doors (ADR-0026), and every refusal its sentence in both
 *    languages;
 *  - the list holds no link; a sender opened is read again from its last
 *    message; *I gave them my new address* only where the address changes;
 *  - deleting the list leaves nothing and takes the yes back;
 *  - what is recorded is `operator`'s, by ids only.
 *
 * UUID family 01880007-…, unused elsewhere in the repo. Senders are invented.
 * The clock is the test's own.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { pgliteDriver, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { CORRESPONDENT_NOTICE, type MailFolder, type MappingConfig } from '@openmig/shared';
import {
  SeededMailbox,
  accountMail,
  everydayMail,
  newsletter,
  personalMail,
  seeded,
} from '@openmig/orchestration/__testing__/who-writes-fakes';
import type { LoadedMapping } from './config-dir.ts';
import { handleCorrespondents, scanJobId, type CorrespondentRouteContext } from './correspondents.ts';
import { start, type SelfhostHandle } from './index.ts';
import { readJson } from './request-body.ts';

const P = '01880007-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const CONN = `${P}10`;
/** The ids the configuration files carry, which the paths name. */
const JANS = `${P}21`;
const CALENDAR = `${P}22`;
const COPYING = `${P}23`;
/** The ids of the stored rows, which the ledger names. */
const JANS_ROW = `${P}31`;
const CALENDAR_ROW = `${P}32`;
const COPYING_ROW = `${P}33`;
const NOW = new Date('2026-12-01T12:00:00Z');

let driver: LedgerDriver;
let server: Server;
let base = '';
let env: Record<string, string | undefined> = {};
/** The old mailbox, by stored row: what the doors and the scan read. */
const mailboxes = new Map<string, SeededMailbox>();
const opened: string[] = [];
/** What the scheduler was handed, held until the test runs it. */
const scheduled: Array<{ jobId: string; task: () => Promise<void> }> = [];

const mapping = (id: string, row: string, address: string): LoadedMapping => ({
  path: `/config/${id}.json`,
  mailboxMappingId: row,
  config: {
    tenantId: TENANT,
    mappingId: id,
    source: { type: 'imap', host: 'imap.old.example', port: 993, user: address, auth: { kind: 'login', passwordFromEnv: 'NOPE' } },
  } as unknown as MappingConfig,
});
const MAPPINGS = [
  mapping(JANS, JANS_ROW, 'jan@old.example'),
  mapping(CALENDAR, CALENDAR_ROW, 'jan.cal@old.example'),
  mapping(COPYING, COPYING_ROW, 'jan2@old.example'),
];

const ctx: CorrespondentRouteContext = {
  get driver() {
    return driver;
  },
  mappings: () => MAPPINGS,
  openSource: async (m) => {
    opened.push(m.mailboxMappingId);
    const source = mailboxes.get(m.mailboxMappingId);
    if (source === undefined) throw new Error('connect ECONNREFUSED 127.0.0.1:1');
    return { source, close: async () => {} };
  },
  runOnce: async (jobId, task) => {
    scheduled.push({ jobId, task });
  },
  sendJson: (res: ServerResponse, code: number, body: unknown) => {
    res.writeHead(code, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  },
  readJson: (req: IncomingMessage) => readJson(req),
  drain: (req: IncomingMessage) =>
    new Promise<void>((resolve) => {
      req.on('end', resolve);
      req.resume();
    }),
  get env() {
    return env;
  },
  now: () => NOW,
};

async function owner(statement: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(statement, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}
const countOf = async (table: string): Promise<number> => Number((await owner(`SELECT count(*)::int AS n FROM ${table}`))[0]!.n);

interface Answer {
  readonly status: number;
  readonly body: Record<string, any>;
}
async function ask(method: string, path: string, body?: Record<string, unknown>, at = base): Promise<Answer> {
  const res = await fetch(`${at}${path}`, {
    method,
    ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const text = await res.text();
  return { status: res.status, body: text === '' ? {} : (JSON.parse(text) as Record<string, any>) };
}

type Schema = { properties?: Record<string, unknown> };
const SPEC = parse(readFileSync(join(import.meta.dirname, '..', '..', 'api', 'docs', 'openapi.yaml'), 'utf8')) as {
  components: { schemas: Record<string, Schema> };
};
/** The managed API's shape of the same answer: one description, two editions. */
function shapedAs(name: string, body: Record<string, unknown>): void {
  const schema = SPEC.components.schemas[name];
  expect(schema, `openapi.yaml has no schema ${name}`).toBeDefined();
  expect(Object.keys(body).sort(), name).toEqual(Object.keys(schema!.properties ?? {}).sort());
}
function refused(res: Answer, status: number, error: string): void {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  expect(res.body.error).toBe(error);
  expect(typeof res.body.message).toBe('string');
  expect(typeof res.body.messageNl).toBe('string');
  expect(res.body.message).not.toBe(res.body.messageNl);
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

async function seedMailbox(row: string, address: string, domains: string[], copied: boolean): Promise<void> {
  const mailbox = row.replace(/-4466554400(\d\d)$/, '-4466554402$1');
  await owner(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address, external_id) VALUES ($1,$2,$3,'user',$4,$4)`, [
    mailbox,
    TENANT,
    CONN,
    address,
  ]);
  await owner(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [row, TENANT, mailbox]);
  for (const domain of domains) {
    await owner('INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)', [TENANT, row, domain]);
    await owner(`INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at) VALUES ($1,$2,$3,$4,$5)`, [
      TENANT,
      row,
      domain,
      copied ? 'completed' : 'in_progress',
      copied ? NOW.toISOString() : null,
    ]);
  }
}

const yes = (id = JANS) => ask('PUT', `/correspondents/${id}/consent`, { notice: CORRESPONDENT_NOTICE });
/** Run what the scheduler was handed, as the appliance's scheduler would. */
async function runScheduled(): Promise<void> {
  for (const job of scheduled.splice(0)) await job.task();
}
/** A yes, a scan pressed, and the scan run. */
async function aList(): Promise<void> {
  expect((await yes()).status).toBe(200);
  expect((await ask('POST', `/correspondents/${JANS}/scan`)).status).toBe(202);
  await runScheduled();
}
const sendersOf = async (): Promise<Array<Record<string, any>>> => (await ask('GET', `/correspondents/${JANS}`)).body.senders;

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await owner(`INSERT INTO tenant (id, name) VALUES ($1,'Home')`, [TENANT]);
  await owner(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','old','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await seedMailbox(JANS_ROW, 'jan@old.example', ['email'], true);
  await seedMailbox(CALENDAR_ROW, 'jan.cal@old.example', ['calendar'], true);
  await seedMailbox(COPYING_ROW, 'jan2@old.example', ['email'], false);

  server = createServer((req, res) => {
    void handleCorrespondents(req, res, ctx)
      .then((handled) => {
        if (!handled) ctx.sendJson(res, 404, { error: 'not_found' });
      })
      .catch((error: unknown) => ctx.sendJson(res, 500, { error: 'fault', said: String(error) }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 120_000);

afterAll(async () => {
  await new Promise((resolve) => server?.close(resolve));
  await driver?.end();
});

beforeEach(async () => {
  env = { OWNPACE_WHO_WRITES: 'true' };
  scheduled.length = 0;
  opened.length = 0;
  mailboxes.clear();
  mailboxes.set(JANS_ROW, jansMailbox());
  await owner('DELETE FROM correspondent_list');
  await owner('DELETE FROM address_change');
  await owner('DELETE FROM audit_log');
});

describe('switched off, which is how an appliance starts', () => {
  it('says so at the first door, and names no mailbox', async () => {
    env = {};
    const res = await ask('GET', '/correspondents');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ enabled: false, mailboxes: [] });
    shapedAs('CorrespondentOverview', res.body);
  });

  it('refuses every other door, having read and written nothing', async () => {
    env = { OWNPACE_WHO_WRITES: 'TRUE' };
    const sender = `${P}99`;
    for (const [method, path, body] of [
      ['GET', `/correspondents/${JANS}`, undefined],
      ['PUT', `/correspondents/${JANS}/consent`, { notice: CORRESPONDENT_NOTICE }],
      ['POST', `/correspondents/${JANS}/scan`, undefined],
      ['GET', `/correspondents/${JANS}/senders/${sender}`, undefined],
      ['POST', `/correspondents/${JANS}/senders/${sender}/actions`, { action: 'stopped' }],
    ] as const) {
      refused(await ask(method, path, body), 409, 'not_enabled');
    }
    // The one door that is never switched off takes a yes back, and there is none here to take.
    expect((await ask('DELETE', `/correspondents/${JANS}`)).status).toBe(200);
    expect(await countOf('correspondent_list')).toBe(0);
    expect(await countOf('audit_log')).toBe(0);
    expect(opened).toEqual([]);
    expect(scheduled).toEqual([]);
  });
});

describe('switched off again, after a list was made', () => {
  it('still lets the list be deleted, and shows and reads nothing for it', async () => {
    await aList();
    expect(await countOf('correspondent')).toBeGreaterThan(0);
    opened.length = 0;
    env = {};
    refused(await ask('GET', `/correspondents/${JANS}`), 409, 'not_enabled');
    const res = await ask('DELETE', `/correspondents/${JANS}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ consent: null, scan: null, senders: [] });
    for (const table of ['correspondent_list', 'correspondent', 'correspondent_action']) expect(await countOf(table), table).toBe(0);
    expect(opened).toEqual([]);
  });
});

describe('switched on', () => {
  it('names every mailbox set up here that copies mail, each behind its own yes', async () => {
    const before = await ask('GET', '/correspondents');
    expect(before.body).toEqual({
      enabled: true,
      mailboxes: [
        { mappingId: JANS, mailbox: 'jan@old.example', consented: false },
        { mappingId: COPYING, mailbox: 'jan2@old.example', consented: false },
      ],
    });
    await yes();
    expect((await ask('GET', '/correspondents')).body.mailboxes).toEqual([
      { mappingId: JANS, mailbox: 'jan@old.example', consented: true },
      { mappingId: COPYING, mailbox: 'jan2@old.example', consented: false },
    ]);
  });

  it('does not know a migration by another name, its stored row’s id included', async () => {
    refused(await ask('GET', `/correspondents/${P}77`), 404, 'mailbox_not_found');
    refused(await ask('GET', `/correspondents/${JANS_ROW}`), 404, 'mailbox_not_found');
    refused(await ask('GET', `/correspondents/${CALENDAR}`), 409, 'no_mail_here');
  });

  it('answers no door it does not have', async () => {
    expect((await ask('POST', '/correspondents')).status).toBe(404);
    expect((await ask('PATCH', `/correspondents/${JANS}`)).status).toBe(404);
    expect((await ask('GET', `/correspondents/${JANS}/scan`)).status).toBe(404);
    expect((await ask('GET', `/correspondents/${JANS}/elsewhere`)).status).toBe(404);
  });
});

describe('before the yes', () => {
  it('shows a mailbox with no list, and has read nothing of it', async () => {
    const res = await ask('GET', `/correspondents/${JANS}`);
    expect(res.status).toBe(200);
    shapedAs('CorrespondentListView', res.body);
    expect(res.body).toMatchObject({ mappingId: JANS, mailbox: 'jan@old.example', notice: CORRESPONDENT_NOTICE, consent: null, scan: null, senders: [] });
    expect(opened).toEqual([]);
  });

  it('starts no scan', async () => {
    refused(await ask('POST', `/correspondents/${JANS}/scan`), 409, 'no_yes');
    expect(scheduled).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('takes a yes only for the notice this build shows', async () => {
    refused(await ask('PUT', `/correspondents/${JANS}/consent`, {}), 400, 'invalid_request');
    refused(await ask('PUT', `/correspondents/${JANS}/consent`, { notice: '2020-01-01' }), 409, 'wrong_notice');
    expect(await countOf('correspondent_list')).toBe(0);
  });
});

describe('the yes, and the scan it allows', () => {
  it('records the yes as the appliance’s owner’s, under the stored row’s id', async () => {
    const res = await yes();
    expect(res.status).toBe(200);
    shapedAs('CorrespondentListView', res.body);
    // The day of a yes is the database's own, as every row's is.
    expect(res.body.consent).toEqual({ at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/), notice: CORRESPONDENT_NOTICE });
    const rows = await owner('SELECT mapping_id, consented_by, notice FROM correspondent_list');
    expect(rows).toEqual([{ mapping_id: JANS_ROW, consented_by: 'operator', notice: CORRESPONDENT_NOTICE }]);
    expect(opened).toEqual([]);
  });

  it('starts the scan on the scheduler under an id of its own, and answers at once', async () => {
    await yes();
    const res = await ask('POST', `/correspondents/${JANS}/scan`);
    expect(res.status).toBe(202);
    expect(Object.keys(res.body).sort()).toEqual(['scan', 'started']);
    expect(res.body.started).toBe(true);
    shapedAs('CorrespondentScan', res.body.scan);
    expect(res.body.scan.state).toBe('queued');
    expect(scheduled.map((job) => job.jobId)).toEqual([scanJobId(JANS)]);
    // Never the id a pass of this migration runs under.
    expect(scanJobId(JANS)).not.toBe(JANS);
    expect(opened).toEqual([]);
  });

  it('starts one scan at a time', async () => {
    await yes();
    expect((await ask('POST', `/correspondents/${JANS}/scan`)).status).toBe(202);
    refused(await ask('POST', `/correspondents/${JANS}/scan`), 409, 'already_scanning');
    expect(scheduled).toHaveLength(1);
    await runScheduled();
    expect((await ask('POST', `/correspondents/${JANS}/scan`)).status).toBe(202);
  });

  it('waits for the first copy of the mail', async () => {
    mailboxes.set(COPYING_ROW, jansMailbox());
    expect((await yes(COPYING)).status).toBe(200);
    refused(await ask('POST', `/correspondents/${COPYING}/scan`), 409, 'first_copy_not_done');
    expect(scheduled).toEqual([]);
  });

  it('ends on the row when the old mailbox could not be opened, and the press still answered', async () => {
    mailboxes.clear();
    await yes();
    expect((await ask('POST', `/correspondents/${JANS}/scan`)).status).toBe(202);
    await runScheduled();
    const scan = (await ask('GET', `/correspondents/${JANS}`)).body.scan;
    expect(scan.state).toBe('stopped');
    // A category, never the error's own words, which could name a host.
    expect(scan.stoppedBecause).toBe('failed');
    expect(JSON.stringify(scan)).not.toContain('ECONNREFUSED');
    // It can be pressed again.
    mailboxes.set(JANS_ROW, jansMailbox());
    expect((await ask('POST', `/correspondents/${JANS}/scan`)).status).toBe(202);
    await runScheduled();
    expect((await ask('GET', `/correspondents/${JANS}`)).body.scan.state).toBe('finished');
  });
});

describe('the list', () => {
  it('holds one row per sender, from header lines alone, and no link', async () => {
    await aList();
    const res = await ask('GET', `/correspondents/${JANS}`);
    shapedAs('CorrespondentListView', res.body);
    shapedAs('CorrespondentScan', res.body.scan);
    expect(res.body.scan.state).toBe('finished');
    const senders = res.body.senders as Array<Record<string, any>>;
    for (const sender of senders) shapedAs('CorrespondentRow', sender);
    expect(senders.map((s) => s.domain).sort()).toEqual(['bank.example', 'club.example', 'shop.example']);
    expect(senders.find((s) => s.domain === 'shop.example')).toMatchObject({ kind: 'list', messages: 2, confirmed: true });
    const said = JSON.stringify(res.body);
    // No link, no reference into the mailbox, nothing of Junk, and no person who simply wrote.
    expect(said).not.toMatch(/https?:|mailto:|seeded:|spam\.example|family\.example|Jan </);
    // Header lines only: the engine asked the mailbox for nothing else.
    const mailbox = mailboxes.get(JANS_ROW)!;
    expect(mailbox.readings.length).toBeGreaterThan(0);
    for (const reading of mailbox.readings) expect(reading.names).not.toContain('Subject');
  });

  it('says which of the two it is: the address changes, or it stays', async () => {
    await aList();
    expect((await ask('GET', `/correspondents/${JANS}`)).body.address).toEqual({ changes: false });
    await owner(
      `INSERT INTO address_change (tenant_id, old_key, old_address, new_address, state, set_by, confirmed_by, confirmed_at)
       VALUES ($1, 'jan@old.example', 'jan@old.example', 'jan@new.example', 'confirmed', 'operator', 'operator', now())`,
      [TENANT],
    );
    expect((await ask('GET', `/correspondents/${JANS}`)).body.address).toEqual({ changes: true, newAddress: 'jan@new.example' });
  });
});

describe('one sender, opened', () => {
  it('is read again from its last message, and offers what that message’s own lines offer', async () => {
    await aList();
    const shop = (await sendersOf()).find((s) => s.domain === 'shop.example')!;
    opened.length = 0;
    const res = await ask('GET', `/correspondents/${JANS}/senders/${shop.id}`);
    expect(res.status).toBe(200);
    shapedAs('CorrespondentDetail', res.body);
    expect(opened).toEqual([JANS_ROW]);
    expect(mailboxes.get(JANS_ROW)!.readAgain).toHaveLength(1);
    const kinds = (res.body.ways as Array<{ kind: string }>).map((way) => way.kind);
    expect(kinds).toEqual(['link', 'mail']);
    expect(res.body.withheld).toBeNull();
    expect(JSON.stringify(res.body.ways)).toContain('https://shop.example/u/4');
  });

  it('offers no way for a sender the old provider did not confirm, and says that it withheld one', async () => {
    await aList();
    const club = (await sendersOf()).find((s) => s.domain === 'club.example')!;
    const res = await ask('GET', `/correspondents/${JANS}/senders/${club.id}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body.ways)).not.toContain('club.example/leave');
    expect(res.body.ways).toEqual([]);
    expect(res.body.withheld).toBe('not_confirmed');
  });

  it('says so when the old mailbox cannot be read now, and shows no stale link', async () => {
    await aList();
    const shop = (await sendersOf()).find((s) => s.domain === 'shop.example')!;
    mailboxes.clear();
    refused(await ask('GET', `/correspondents/${JANS}/senders/${shop.id}`), 409, 'mailbox_not_readable');
  });

  it('does not know a sender that is not on this list', async () => {
    await aList();
    refused(await ask('GET', `/correspondents/${JANS}/senders/${P}99`), 404, 'sender_not_found');
    refused(await ask('GET', `/correspondents/${JANS}/senders/not-an-id`), 404, 'sender_not_found');
  });
});

describe('a sender, marked', () => {
  it('keeps the newest mark as its state', async () => {
    await aList();
    const bank = (await sendersOf()).find((s) => s.domain === 'bank.example')!;
    const res = await ask('POST', `/correspondents/${JANS}/senders/${bank.id}/actions`, { action: 'stopped' });
    expect(res.status).toBe(200);
    shapedAs('CorrespondentRow', res.body);
    expect(res.body.mark).toBe('stopped');
    expect((await sendersOf()).find((s) => s.id === bank.id)!.mark).toBe('stopped');
    refused(await ask('POST', `/correspondents/${JANS}/senders/${bank.id}/actions`, { action: 'unsubscribed_for_me' }), 400, 'invalid_request');
  });

  it('takes “I gave them my new address” only where the address changes', async () => {
    await aList();
    const bank = (await sendersOf()).find((s) => s.domain === 'bank.example')!;
    refused(await ask('POST', `/correspondents/${JANS}/senders/${bank.id}/actions`, { action: 'moved' }), 409, 'nothing_to_move');
    await owner(
      `INSERT INTO address_change (tenant_id, old_key, old_address, new_address, state, set_by, confirmed_by, confirmed_at)
       VALUES ($1, 'jan@old.example', 'jan@old.example', 'jan@new.example', 'confirmed', 'operator', 'operator', now())`,
      [TENANT],
    );
    const res = await ask('POST', `/correspondents/${JANS}/senders/${bank.id}/actions`, { action: 'moved' });
    expect(res.status).toBe(200);
    expect(res.body.mark).toBe('moved');
  });
});

describe('the list, deleted', () => {
  it('leaves nothing, and takes the yes back', async () => {
    await aList();
    const senders = await sendersOf();
    await ask('POST', `/correspondents/${JANS}/senders/${senders[0]!.id}/actions`, { action: 'stopped' });
    expect(await countOf('correspondent')).toBeGreaterThan(0);
    const res = await ask('DELETE', `/correspondents/${JANS}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ consent: null, scan: null, senders: [] });
    for (const table of ['correspondent_list', 'correspondent', 'correspondent_action']) expect(await countOf(table), table).toBe(0);
    refused(await ask('POST', `/correspondents/${JANS}/scan`), 409, 'no_yes');
  });
});

describe('what is recorded', () => {
  it('is the appliance’s owner’s, by ids only: never a sender, a domain, an address or a folder', async () => {
    await aList();
    const senders = await sendersOf();
    await ask('POST', `/correspondents/${JANS}/senders/${senders[0]!.id}/actions`, { action: 'stopped' });
    await ask('DELETE', `/correspondents/${JANS}`);
    const logged = await owner('SELECT actor, action, entity, detail FROM audit_log ORDER BY at');
    expect(logged.map((row) => row.action)).toEqual([
      'correspondent_list.consented',
      'correspondent_list.scan_started',
      'correspondent.marked',
      'correspondent_list.deleted',
    ]);
    for (const row of logged) expect(row.actor).toBe('operator');
    const text = JSON.stringify(logged);
    expect(text).not.toMatch(/shop\.example|club\.example|bank\.example|Shop News|The Club|old\.example|INBOX/);
    expect(text).toContain(JANS_ROW);
    expect(text).toContain(senders[0]!.id);
  });
});

describe('the appliance itself', () => {
  const dirs: string[] = [];
  let handle: SelfhostHandle | undefined;
  const before = process.env.OWNPACE_WHO_WRITES;

  afterAll(async () => {
    await handle?.stop();
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
    if (before === undefined) delete process.env.OWNPACE_WHO_WRITES;
    else process.env.OWNPACE_WHO_WRITES = before;
  });

  it('answers the doors, off unless its owner set the switch, and names a mail-less migration nowhere', async () => {
    const cfg = mkdtempSync(join(tmpdir(), 'ownpace-who-writes-cfg-'));
    const data = mkdtempSync(join(tmpdir(), 'ownpace-who-writes-db-'));
    dirs.push(cfg, data);
    const dav = {
      type: 'carddav',
      url: 'http://127.0.0.1:1/remote.php/dav',
      user: 'nobody',
      auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
    };
    writeFileSync(
      join(cfg, 'contacts.json'),
      JSON.stringify({
        tenantId: `${P}51`,
        mappingId: `${P}52`,
        schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
        source: dav,
        target: dav,
        domains: { contacts: { enabled: true, source: dav, target: dav } },
      }),
    );
    delete process.env.OWNPACE_WHO_WRITES;
    handle = await start({ persistence: 'pglite', pgliteDataDir: data, configDir: cfg, port: 0, host: '127.0.0.1' });
    const at = `http://127.0.0.1:${handle.port}`;

    expect((await ask('GET', '/correspondents', undefined, at)).body).toEqual({ enabled: false, mailboxes: [] });
    refused(await ask('PUT', `/correspondents/${P}52/consent`, { notice: CORRESPONDENT_NOTICE }, at), 409, 'not_enabled');

    process.env.OWNPACE_WHO_WRITES = 'true';
    expect((await ask('GET', '/correspondents', undefined, at)).body).toEqual({ enabled: true, mailboxes: [] });
    refused(await ask('GET', `/correspondents/${P}52`, undefined, at), 409, 'no_mail_here');
    refused(await ask('GET', `/correspondents/${P}77`, undefined, at), 404, 'mailbox_not_found');
  }, 120_000);
});
