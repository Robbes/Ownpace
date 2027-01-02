// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO A CALENDAR WAS SHARED WITH, CARRIED OVER (workplan 0171 T7), on the
 * managed edition: read off the old system when somebody asks for the list,
 * and shared again on the new one when somebody presses.
 *
 * Through the real routes, over a real in-process ledger, between two stand-in
 * Nextclouds on this machine that are as strict as the real one
 * (`nextcloud-calendars-fake.ts`): Bea's old calendars, and the account they
 * were copied to. What it would cost if wrong: a family whose shared calendar
 * nobody shares again after the move, or an event shown to somebody who never
 * saw it. So: only Bea's own calendars have rows, only this migration's, and
 * only when it copies calendars; the calendar that is shared is the one its
 * events were copied into; and what the new system said is not believed until
 * its own list has the person.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { SecretStore } from '@openmig/core/secret-store';
import { fileNaturalKeyHash, addressKey, log, shareRefusalSaid, type CalendarShareRefusal } from '@openmig/shared';
import {
  FakeNextcloudCalendars,
  calendarOf,
  onLoopback,
  type FakeCalendar,
} from '../../../../../packages/connectors/src/__testing__/nextcloud-calendars-fake.ts';

// UUID family 0171a700-…, unused elsewhere in the repo.
const id = (n: number) => `0171a700-e29b-41d4-a716-4466554400${String(n).padStart(2, '0')}`;
const TENANT = id(1);
const SOURCE = id(11);
const GRANTED_SOURCE = id(12);
const TARGET = id(13);
const PLAIN_TARGET = id(14);
const [SOURCE_BOX, GRANTED_BOX, TARGET_BOX, PLAIN_BOX, FILES_BOX] = [id(21), id(22), id(23), id(24), id(25)];
/** Bea's migration; the same calendars through a person's own grant; one of files alone; one to another server. */
const [MAPPING, GRANTED, FILES_ONLY, ELSEWHERE] = [id(31), id(32), id(33), id(34)];

process.env.SECRET_ENCRYPTION_KEY ??= 'a'.repeat(64);

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'bea', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: migrationRoutes } = await import('./index.ts');
const { default: permissionRoutes } = await import('../permissions.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);
app.use('/api/permissions', permissionRoutes);

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<Record<string, unknown>>(text, params)).rows;
  } finally {
    await conn.release();
  }
}

const DAV = '/remote.php/dav';
const FAMILY = `${DAV}/calendars/bea/family/`;
/** The old system: what Bea shares, and one calendar Anna shares with her. */
const old = new FakeNextcloudCalendars(
  [{ name: 'bea' }, { name: 'anna' }, { name: 'carl' }],
  [
    calendarOf('bea', 'family', { 'users/anna': 'read-write', 'users/carl': 'read', 'groups/choir': 'read' }, 'Family'),
    calendarOf('bea', 'work', {}, 'Work'),
    calendarOf('anna', 'rota', { 'users/bea': 'read', 'users/carl': 'read' }, 'Rota'),
  ],
);
/** The new one. Bea's events went into a calendar whose address is not its name. */
let there: FakeCalendar;
let cloud: FakeNextcloudCalendars;
let oldSite: Awaited<ReturnType<typeof onLoopback>>;
let newSite: Awaited<ReturnType<typeof onLoopback>>;

beforeAll(async () => {
  oldSite = await onLoopback(old);
  newSite = await onLoopback({ request: (o) => cloud.request(o) });
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1, $2)', [TENANT, 'a calendar shared again']);
  const credentials = { username: 'bea', password: old.password };
  const connection = (cid: string, role: string, kind: string, config: object) =>
    sql(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1, $2, $3, $4, $4, $5::jsonb, 'connected')`,
      [cid, TENANT, role, kind, JSON.stringify(config)],
    );
  await connection(SOURCE, 'source', 'nextcloud', { url: `${oldSite.origin}${DAV}`, credentials });
  // Connected through a link: the connection holds no secret, the migration the person's own.
  await connection(GRANTED_SOURCE, 'source', 'nextcloud', { url: `${oldSite.origin}${DAV}` });
  // As the card of a Nextcloud stores it: its address, and no host.
  await connection(TARGET, 'target', 'nextcloud', { url: `${newSite.origin}${DAV}`, useSsl: true, credentials });
  await connection(PLAIN_TARGET, 'target', 'caldav', { host: 'dav.example.org', port: 443, credentials });
  for (const [box, conn] of [[SOURCE_BOX, SOURCE], [GRANTED_BOX, GRANTED_SOURCE], [TARGET_BOX, TARGET], [PLAIN_BOX, PLAIN_TARGET], [FILES_BOX, TARGET]]) {
    await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1, $2, $3, 'user', 'bea@example.org')`, [box, TENANT, conn]);
  }
  const mapping = async (mid: string, source: string, target: string, domains: readonly string[], secret: string | null = null) => {
    await sql(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, source_secret_ref) VALUES ($1, $2, $3, $4, 'active', $5)`,
      [mid, TENANT, source, target, secret],
    );
    for (const domain of domains) {
      await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [TENANT, mid, domain]);
      await sql(`INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1, $2, $3, 'active', now())`, [TENANT, mid, domain]);
    }
  };
  await mapping(MAPPING, SOURCE_BOX, TARGET_BOX, ['calendar', 'file']);
  await mapping(GRANTED, GRANTED_BOX, TARGET_BOX, ['calendar'], JSON.stringify(SecretStore.encryptCredentials(credentials).encrypted));
  await mapping(FILES_ONLY, SOURCE_BOX, FILES_BOX, ['file']);
  // Its calendars were left out on *What moves?*, which the scope keeps as a row of its own.
  await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'calendar', false)`, [TENANT, FILES_ONLY]);
  await mapping(ELSEWHERE, SOURCE_BOX, PLAIN_BOX, ['calendar']);
  await sql(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref)
     VALUES ($1, $2, 'calendar', $3, 'uid-1', 'uid-1', 'copied', '{"id": "/calendars/bea/gezin-2/uid-1.ics"}'::jsonb)`,
    [TENANT, MAPPING, FAMILY],
  );
}, 120_000);

afterAll(async () => {
  await oldSite.close();
  await newSite.close();
  await driver.end?.();
});

let logged: string[] = [];
beforeEach(async () => {
  logged = [];
  for (const level of ['warn', 'error', 'info'] as const) {
    vi.spyOn(log, level).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')));
  }
  there = calendarOf('bea', 'gezin-2', {}, 'Gezin');
  cloud = new FakeNextcloudCalendars([{ name: 'bea' }, { name: 'anna' }, { name: 'karel', email: 'carl@example.org' }], [there]);
  await sql('DELETE FROM share_grant');
  await sql('DELETE FROM address_change');
  await sql(`UPDATE path_lifecycle SET state = 'active'`);
  await sql(`UPDATE mailbox_mapping SET status = 'active'`);
});
afterEach(() => vi.restoreAllMocks());

interface Row {
  id: string;
  subject: string;
  onLabel: string;
  grantee?: string;
  role: string;
  verdict: string;
  verdictTarget: string;
  verdictTargetNl: string;
  itemKey?: string;
  state: string;
}
const rescan = async (mapping = MAPPING) => (await request(app).post(`/api/migrations/${mapping}/sharing/rescan`).send({}).expect(200)).body as {
  open: number;
  blindSpots: string[];
  blindSpotsNl: string[];
  notRead: Array<{ about: string }>;
};
const list = async (mapping = MAPPING) => (await request(app).get(`/api/migrations/${mapping}/sharing`).expect(200)).body as { grants: Row[]; summary: { openManual: number }; beforeCutover: string[] };
const calendarsIn = async (mapping = MAPPING) => (await list(mapping)).grants.filter((g) => g.subject === 'calendar');
const rowOf = async (grantee: string) => (await calendarsIn()).find((g) => g.grantee === grantee)!;
/** One data type past its switch, and the migration with the last of them, as the switch itself writes it. */
const switched = async (domain: string, mapping = MAPPING) => {
  await sql(`UPDATE path_lifecycle SET state = 'cutover' WHERE mapping_id = $1 AND domain = $2`, [mapping, domain]);
  await sql(
    `UPDATE mailbox_mapping SET status = 'cutover'
      WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM path_lifecycle WHERE mapping_id = $1 AND state <> 'cutover')`,
    [mapping],
  );
};
const apply = (row: Row, body: object = {}, mapping = MAPPING) =>
  request(app).post(`/api/migrations/${mapping}/sharing/${row.id}/decision`).send({ action: 'apply', ...body });
/** The answer of a refused press: our sentence for why, with its reference, in both languages. */
const refusedAs = (answer: { message?: string; messageNl?: string }, why: CalendarShareRefusal) => {
  const said = shareRefusalSaid({ kind: 'calendar', why });
  expect(answer.message).toMatch(/ Reference [0-9a-f]{8}\.$/);
  expect([answer.message!.replace(/ Reference \w+\.$/, ''), answer.messageNl!.replace(/ Referentie \w+\.$/, '')]).toEqual([said.en, said.nl]);
};

describe('who each calendar is shared with, read when somebody asks', () => {
  it("one row for each person on each of Bea's own calendars, and none on Anna's", async () => {
    const { blindSpots } = await rescan();
    expect(blindSpots.join(' ')).not.toMatch(/calendar/i);
    expect((await calendarsIn()).map((g) => [g.onLabel, g.grantee, g.role, g.verdict]).sort()).toEqual([
      ['Family', 'anna', 'read-write', 'clean'],
      ['Family', 'carl', 'read', 'clean'],
      ['Family', 'choir', 'read (group)', 'manual'],
    ]);
    expect(await rowOf('anna')).toMatchObject({
      itemKey: FAMILY,
      verdictTarget: 'a Nextcloud share of this calendar, with write access',
      verdictTargetNl: 'een Nextcloud-deling van deze agenda, met schrijfrechten',
    });
    expect((await list()).summary.openManual).toBe(1);
  });

  it('through the grant a person gave for this migration, naming the calendars as before (ADR-0035)', async () => {
    await rescan(GRANTED);
    expect((await calendarsIn(GRANTED)).map((g) => [g.onLabel, g.grantee])).toContainEqual(['Family', 'anna']);
  });

  it('is said not to be read where this migration copies no calendars', async () => {
    const { blindSpots, blindSpotsNl, notRead } = await rescan(FILES_ONLY);
    expect(blindSpots.join(' ')).toContain('This migration does not copy calendars');
    expect(blindSpotsNl.join(' ')).toContain("Deze migratie kopieert geen agenda's");
    // And the page, which speaks of what is copied, has nothing of them (2027-01-01).
    expect(notRead.map(({ about }) => about)).toEqual(['drive_item']);
    expect(await calendarsIn(FILES_ONLY)).toEqual([]);
  });

  it('is a person’s to carry over where the new account is no Nextcloud, in the list and in the report', async () => {
    await rescan(ELSEWHERE);
    const rows = await calendarsIn(ELSEWHERE);
    expect(rows.map((g) => g.verdict)).toEqual(rows.map(() => 'manual'));
    expect(rows.find((g) => g.grantee === 'anna')).toMatchObject({
      verdictTarget: 'share this calendar yourself in the new account, with write access',
      verdictTargetNl: 'deel deze agenda zelf in het nieuwe account, met schrijfrechten',
    });
    const report = (mapping: string) => request(app).get(`/api/permissions/report?mappingId=${mapping}`).expect(200);
    expect((await report(ELSEWHERE)).text).toContain('| Family | anna | read-write | **by hand** — share this calendar yourself');
    expect((await report(MAPPING)).text).toContain('| Family | anna | read-write | a Nextcloud share of this calendar, with write access |');
  });
});

describe('a calendar shared again when somebody presses', () => {
  beforeEach(async () => {
    await rescan();
  });

  it('never before the calendars’ own switch; then on the calendar its events are in', async () => {
    await switched('file');
    const early = await apply(await rowOf('anna'));
    expect([early.status, early.body.error]).toEqual([409, 'not_cut_over']);
    expect(there.shares.size).toBe(0);
    // Which the list says too, so that the page offers no such press (workplan 0052 T10).
    expect((await list()).beforeCutover).toEqual(['calendar']);

    await switched('calendar');
    expect((await list()).beforeCutover).toEqual([]);
    const done = await apply(await rowOf('anna'));
    expect(done.status).toBe(200);
    expect(done.body.grant).toMatchObject({ state: 'applied', decidedBy: 'bea' });
    expect([...there.shares]).toEqual([['users/anna', 'read-write']]);
  });

  it('somebody the new account does not know stays open, said in our words, and named in no log line', async () => {
    await switched('calendar');
    const refused = await apply(await rowOf('carl'));
    expect([refused.status, refused.body.error]).toEqual([409, 'target_refused']);
    refusedAs(refused.body, 'calendarNoAccount');
    expect((await rowOf('carl')).state).toBe('open');
    expect(logged.join('\n')).not.toMatch(/carl|family|gezin/i);

    // Whoever decides types the name of the account there, and the record keeps it.
    const typed = await apply(await rowOf('carl'), { grantee: 'karel' });
    expect(typed.status).toBe(200);
    expect(there.shares.get('users/karel')).toBe('read');
    const [event] = await sql(`SELECT detail FROM audit_log WHERE action = 'share.applied' AND detail ->> 'grantee' = 'carl'`);
    expect(event!.detail).toMatchObject({ sentTo: 'karel' });
  });

  it('a share somebody made there by hand is left as it is', async () => {
    await switched('calendar');
    there.shares.set('users/anna', 'read');
    refusedAs((await apply(await rowOf('anna'))).body, 'calendarSharedToRead');
    expect([...there.shares]).toEqual([['users/anna', 'read']]);
    expect(cloud.shared).toEqual([]);
  });

  it('all of them in one go: each calendar once, a file to its own share, and what is a person’s left to them', async () => {
    await sql(
      `INSERT INTO share_grant (tenant_id, mapping_id, grant_hash, subject, on_label, grantee, role, raw, verdict, verdict_target)
       VALUES ($1, $2, 'a-file', 'drive_item', 'plan.odt', 'anna@example.org', 'reader', '{}', 'clean', 'a Nextcloud share')`,
      [TENANT, MAPPING],
    );
    await sql(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref)
       VALUES ($1, $2, 'file', '', 'plan.odt', $3, 'copied', '{"id":"plan.odt"}'::jsonb)`,
      [TENANT, MAPPING, fileNaturalKeyHash('plan.odt')],
    );
    await switched('calendar');
    await switched('file');
    const { body } = await request(app).post(`/api/migrations/${MAPPING}/sharing/apply-all`).send({}).expect(200);
    expect(body.applied.map((r: Row) => r.grantee)).toEqual(['anna']);
    expect(body.leftForChecklist).toEqual({ links: 0, manual: 1 });
    expect(body.refused.map((r: { on: string }) => r.on).sort()).toEqual(['Family', 'plan.odt']);
    // The file's share was asked at the address the Nextcloud's card stores.
    expect(cloud.requests.filter((r) => r.url.includes('/ocs/v2.php/')).length).toBeGreaterThan(0);
    expect(there.shares.has('users/anna')).toBe(true);
  });

  it('is a person’s where the new account is no Nextcloud, whatever its row was stored as', async () => {
    await rescan(ELSEWHERE);
    await switched('calendar', ELSEWHERE);
    await sql(`UPDATE share_grant SET verdict = 'clean' WHERE mapping_id = $1`, [ELSEWHERE]);
    const row = (await calendarsIn(ELSEWHERE)).find((g) => g.grantee === 'anna')!;
    const refused = await apply(row, {}, ELSEWHERE);
    expect([refused.status, refused.body.error]).toEqual([409, 'manual_only']);
  });

  it('a grantee whose address changes is sent to the new one, by a press of one row and of all', async () => {
    await switched('calendar');
    await sql(`UPDATE share_grant SET grantee = 'carl@old.example.org' WHERE grantee = 'carl'`);
    await sql(
      `INSERT INTO address_change (tenant_id, old_key, old_address, new_address, state, set_by, confirmed_by, confirmed_at)
       VALUES ($1, $2, 'carl@old.example.org', 'carl@example.org', 'confirmed', 'bea', 'bea', now())`,
      [TENANT, addressKey('carl@old.example.org')],
    );
    expect((await apply(await rowOf('carl@old.example.org'))).status).toBe(200);
    expect([...there.shares]).toEqual([['users/karel', 'read']]);
    const [event] = await sql(`SELECT detail FROM audit_log WHERE action = 'share.applied' AND detail ->> 'grantee' = 'carl@old.example.org'`);
    expect(event!.detail).toMatchObject({ sentTo: 'carl@example.org' });

    there.shares.clear();
    await sql(`UPDATE share_grant SET state = 'open', decided_by = NULL, decided_at = NULL WHERE grantee = 'carl@old.example.org'`);
    await request(app).post(`/api/migrations/${MAPPING}/sharing/apply-all`).send({}).expect(200);
    expect(there.shares.get('users/karel')).toBe('read');
  });

  it('a calendar whose copies share a calendar with another one’s is not shared', async () => {
    await switched('calendar');
    await sql(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref)
       VALUES ($1, $2, 'calendar', $3, 'uid-2', 'uid-2', 'copied', '{"id": "/calendars/bea/gezin-2/uid-2.ics"}'::jsonb)`,
      [TENANT, MAPPING, `${DAV}/calendars/bea/work/`],
    );
    refusedAs((await apply(await rowOf('anna'))).body, 'calendarWithAnother');
    expect(cloud.requests).toEqual([]);
    await sql(`DELETE FROM item WHERE natural_key = 'uid-2'`);
  });
});
