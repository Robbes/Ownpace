// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A YEAR NOBODY CONFIRMED, BY THE TWO JOBS THEMSELVES (terms §8; workplan 0189
 * T21). `a-year-nobody-confirmed.unit.test.ts` holds each morning and each hour
 * of that year on the in-process database, and `twelve-months.unit.test.ts` the
 * rule.
 *
 * This is the jobs' own runs on a real PostgreSQL. They find the organisations
 * on the system role, and read and write each as `app_user` under row security,
 * on the pools they open themselves. The mail goes over SMTP to a mail server
 * in this process.
 *
 *  - an organisation whose day has come: the month task stops the migration
 *    before it counts, so the month makes no invoice for it, and the morning
 *    says to its owners and admins that it stopped, once;
 *  - one whose last confirmed month this is: the morning says on which day it
 *    stops, once, and records that day, which the app then reads;
 *  - one whose plan was ordered last week: nothing of the kind, and its month is
 *    invoiced.
 *
 * And one thing only two connections can show: a press on *Start* that is on
 * its way when the stop comes is waited for, and counts.
 *
 * Handed its database (`an-integration-test-is-handed-its-database`), and the
 * jobs visit every organisation in it, so what is counted is this file's own.
 *
 * UUID family: 0189c5e4-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Pool } from 'pg';
import { withTenant } from '@openmig/ledger';
import { readStops } from '@openmig/managed';
import type { JobRunnerPort, RunContext } from './run-context.ts';
import type { Morning } from './managed-cadence-email.ts';
import { aMailServer, type Mail } from './__testing__/a-mail-server-in-this-process.ts';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const urlWith = (change: (url: URL) => void): string => {
  const url = new URL(PG);
  change(url);
  return url.toString();
};

const P = '0189c5e4-e29b-41d4-a716-4466554400';
const DUE = { tenant: `${P}01`, account: `${P}11`, box: `${P}21`, mapping: `${P}31`, at: 'due-0189c5e4.example.test' };
const LAST_MONTH = { tenant: `${P}02`, account: `${P}12`, box: `${P}22`, mapping: `${P}32`, at: 'last-0189c5e4.example.test' };
const ORDERED = { tenant: `${P}03`, account: `${P}13`, box: `${P}23`, mapping: `${P}33`, at: 'ordered-0189c5e4.example.test' };
const PRESSED = { tenant: `${P}04`, account: `${P}14`, box: `${P}24`, mapping: `${P}34`, at: 'pressed-0189c5e4.example.test' };
const ORGANISATIONS = [DUE, LAST_MONTH, ORDERED, PRESSED] as const;
type Organisation = (typeof ORGANISATIONS)[number];

const NOW = new Date();
/** The month task asks an hour ahead: in the last hour of a month it sees the next one. */
const SEEN = new Date(NOW.getTime() + 60 * 60_000);
const monthsFrom = (n: number, from = NOW, day = 1) => new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + n, day, 9));
const month = (at: Date) => at.toISOString().slice(0, 7);

const mailServer = aMailServer();
const NOTHING_ASKED: JobRunnerPort = {
  name: 'pg-boss',
  enqueue: () => Promise.reject(new Error('neither job enqueues anything')),
  enqueueAndWait: () => Promise.reject(new Error('neither job waits for anything')),
  verdict: () => Promise.reject(new Error('neither job asks after a run')),
  cancel: () => Promise.reject(new Error('neither job cancels a run')),
};

let owner: Pool;
let app: Pool;
type Run = (payload: unknown, context: RunContext) => Promise<unknown>;
let morning: Run;
let monthTask: Run;
let stopOfOrganisation: (pool: Pool, organisation: string, now: Date) => Promise<readonly string[]>;
let runs = 0;
const context = (): RunContext => ({ runId: `0189c5e4-run-${(runs += 1)}`, runner: NOTHING_ASKED });

/** One morning, and the mails it sent to anybody of these. */
async function aMorning(): Promise<{ readonly came: Morning; readonly told: readonly Mail[] }> {
  const before = mailServer.taken.length;
  const came = (await morning({}, context())) as Morning;
  return { came, told: mailServer.taken.slice(before).filter((m) => m.to.some((to) => ORGANISATIONS.some((o) => to.endsWith(`@${o.at}`)))) };
}
const to = (of: Organisation, told: readonly Mail[]) => told.filter((m) => m.to.some((a) => a.endsWith(`@${of.at}`)));
const ownersAndAdmins = (of: Organisation) => [`admin@${of.at}`, `owner@${of.at}`];

/** An invoice outlives its organisation, so it goes by its reference, or a second run on one database finds the first one's. */
const forgetTheRows = async () => {
  const ids = ORGANISATIONS.map((o) => o.tenant);
  await owner.query('DELETE FROM invoice WHERE reference LIKE ANY($1::text[])', [ids.map((id) => `ownpace-${id}-%`)]);
  await owner.query('DELETE FROM tenant WHERE id = ANY($1::uuid[])', [ids]);
};

/** An organisation on Small, with one migration, both chosen on one day. */
async function organisation(o: Organisation, chosen: Date, ordered = chosen): Promise<void> {
  await owner.query(
    `INSERT INTO tenant (id, name, status, settings) VALUES ($1, 'Familie Jansen', 'active', '{"notifications":{"locale":"nl"}}'::jsonb)`,
    [o.tenant],
  );
  for (const [who, role, status] of [
    ['owner', 'owner', 'active'],
    ['admin', 'admin', 'active'],
    ['left', 'owner', 'removed'],
  ]) {
    await owner.query(`INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES ($1, $2, $3, $4, $5)`, [
      o.tenant,
      `${who}-0189c5e4`,
      `${who}@${o.at}`,
      role,
      status,
    ]);
  }
  await owner.query(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1, $2, 'source', 'gmail', 'g', '{}', 'connected')`,
    [o.account, o.tenant],
  );
  await owner.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [o.box, o.tenant, o.account]);
  await owner.query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, name, status, schedule) VALUES ($1, $2, $3, 'Gmail naar Soverin', 'active', '0 * * * *')`,
    [o.mapping, o.tenant, o.box],
  );
  await owner.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [o.tenant, o.mapping]);
  await owner.query(
    `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1, $2, 'email', 'active', $3)`,
    [o.tenant, o.mapping, chosen],
  );
  await owner.query(
    `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis, consented_at)
     VALUES ($1, 'tier', 'small', 500, 5, 'owner-0189c5e4', 'pick', $2)`,
    [o.tenant, ordered],
  );
  await owner.query(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by, picked_at) VALUES ($1, 'small', 5, 'owner-0189c5e4', $2)`, [
    o.tenant,
    ordered,
  ]);
}

/** Chosen thirteen months ago, and said last month: its day is the first of this one. */
async function whoseDayHasCome(o: Organisation): Promise<void> {
  await organisation(o, monthsFrom(-13, SEEN, 10));
  await owner.query(
    `INSERT INTO audit_log (tenant_id, actor, action, entity, detail, at) VALUES ($1, 'system:twelve-months', 'confirmation_due', 'mapping', $2, $3)`,
    [o.tenant, { mappingId: o.mapping, until: `${month(SEEN)}-01` }, monthsFrom(-1, SEEN)],
  );
}

const invoiced = async (of: Organisation) =>
  (await owner.query(`SELECT count(*)::int AS n FROM invoice WHERE tenant_id = $1 AND kind = 'invoice'`, [of.tenant])).rows[0].n as number;

beforeAll(async () => {
  owner = new Pool({ connectionString: PG });
  await forgetTheRows();
  await whoseDayHasCome(DUE);
  // Chosen eleven months ago: this month is the last it stands for.
  await organisation(LAST_MONTH, monthsFrom(-11, NOW, 10));
  // As long ago, but its plan was ordered last week.
  await organisation(ORDERED, monthsFrom(-11, NOW, 10), new Date(NOW.getTime() - 7 * 24 * 60 * 60_000));

  const appUrl = urlWith((url) => Object.assign(url, { username: 'app_user', password: 'app_password' }));
  app = new Pool({ connectionString: appUrl });
  vi.stubEnv('APP_DATABASE_URL', appUrl);
  vi.stubEnv('SYSTEM_DATABASE_URL', urlWith((url) => url.searchParams.set('options', '-c role=ownpace_system')));
  vi.stubEnv('SMTP_HOST', '127.0.0.1');
  vi.stubEnv('SMTP_PORT', String(await mailServer.listen()));
  vi.stubEnv('NOTIFY_FROM', 'ownpace@example.test');
  vi.stubEnv('NOTIFY_TO', 'operator@example.test');
  vi.stubEnv('WEB_URL', 'https://app.example.test');
  // Invoices are made: outside the Alpha, from a month long past.
  vi.stubEnv('OWNPACE_STAGE', '');
  vi.stubEnv('OWNPACE_BILLING_FROM', month(monthsFrom(-24)));
  ({ managedCadenceEmailRun: morning } = await import('./managed-cadence-email.ts'));
  ({ managedMonthInvoicesRun: monthTask, stopOfOrganisation } = await import('./managed-month-invoices.ts'));
}, 120_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  await mailServer.close();
  await forgetTheRows();
  await app.end();
  await owner.end();
});

describe('the two jobs, on their own pools and over SMTP', () => {
  it('the month task stops what nobody confirmed before it counts, and that month makes no invoice for it', async () => {
    const came = (await monthTask({}, context())) as { readonly stopped: number };
    expect(came.stopped).toBeGreaterThanOrEqual(1);
    const { rows } = await owner.query(
      `SELECT m.status, p.state, p.ended_at IS NOT NULL AS ended FROM mailbox_mapping m JOIN path_lifecycle p ON p.mapping_id = m.id WHERE m.id = $1`,
      [DUE.mapping],
    );
    expect(rows).toEqual([{ status: 'paused', state: 'ready', ended: true }]);
    expect(await invoiced(DUE)).toBe(0);
    // The two that somebody confirmed run on, and are invoiced.
    expect(await invoiced(LAST_MONTH)).toBe(1);
    expect(await invoiced(ORDERED)).toBe(1);
    const statuses = await owner.query(`SELECT DISTINCT status FROM mailbox_mapping WHERE id = ANY($1::uuid[])`, [
      [LAST_MONTH.mapping, ORDERED.mapping],
    ]);
    expect(statuses.rows).toEqual([{ status: 'active' }]);
  });

  it('the morning tells the one that it stopped and the other on which day it will, once, and nobody else', async () => {
    const { came, told } = await aMorning();
    expect(came.stops.sent).toBeGreaterThanOrEqual(1);
    expect(came.stopped.sent).toBeGreaterThanOrEqual(1);

    const [itStopped, ...more] = to(DUE, told);
    expect(more).toEqual([]);
    expect([...itStopped!.to].sort()).toEqual(ownersAndAdmins(DUE));
    expect(itStopped!.text).toContain('Deze migratie is gestopt op 1 ');
    expect(itStopped!.text).toContain(`https://app.example.test/mappings/${DUE.mapping}\n`);

    const [itStops, ...again] = to(LAST_MONTH, told);
    expect(again).toEqual([]);
    expect([...itStops!.to].sort()).toEqual(ownersAndAdmins(LAST_MONTH));
    expect(itStops!.text).toMatch(/Deze migratie stopt op 1 [a-z]+ 20\d\d, tenzij u voor Houden kiest\./);
    // The day is on record, in that organisation's own scope, for the app to say.
    const stands = await withTenant(app, LAST_MONTH.tenant, (db) => readStops(db, LAST_MONTH.tenant, new Date()));
    expect(stands.map((one) => one.mappingId)).toEqual([LAST_MONTH.mapping]);

    expect(to(ORDERED, told)).toEqual([]);
    expect((await aMorning()).told, 'the next morning').toEqual([]);
  });

  it('a press on Start that is on its way when the stop comes is waited for, and counts', async () => {
    await whoseDayHasCome(PRESSED);
    const press = await owner.connect();
    try {
      // As the start does it: the migration's row and its line on the audit log, in one transaction.
      await press.query('BEGIN');
      await press.query('UPDATE mailbox_mapping SET updated_at = now() WHERE id = $1', [PRESSED.mapping]);
      await press.query(
        `INSERT INTO audit_log (tenant_id, actor, action, entity, detail) VALUES ($1, 'owner-0189c5e4', 'mapping.status', 'mapping', $2)`,
        [PRESSED.tenant, { mappingId: PRESSED.mapping, from: 'paused', to: 'active', via: 'start' }],
      );
      const stop = stopOfOrganisation(app, PRESSED.tenant, NOW);
      await vi.waitFor(async () => {
        const { rows } = await owner.query(`SELECT 1 FROM pg_stat_activity WHERE usename = 'app_user' AND wait_event_type = 'Lock'`);
        expect(rows).toHaveLength(1);
      }, 10_000);
      await press.query('COMMIT');
      expect(await stop).toEqual([]);
    } finally {
      press.release();
    }
    const { rows } = await owner.query('SELECT state FROM path_lifecycle WHERE mapping_id = $1', [PRESSED.mapping]);
    expect(rows).toEqual([{ state: 'active' }]);
  });
});
