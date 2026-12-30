// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MORNING THAT MAILS EACH ORGANISATION (workplans 0157 T7, 0189 T21 and T22).
 *
 * Every morning one job asks each active organisation three things: which of
 * its migrations look less often now, which stop copying before tomorrow is
 * over because a grace period ends and nobody chose, and whether to keep a
 * migration in which nothing is left to do, or finish it. It mails its owners
 * and admins about each. `a-slower-cadence-said-once.unit.test.ts`,
 * `a-grace-period-told-once.unit.test.ts` and
 * `a-question-asked-every-month.unit.test.ts` hold what is told and when, on
 * the in-process database, with the channel replaced by a list.
 *
 * This is the job's own run on a real PostgreSQL. It finds the organisations on
 * the system role, reads and writes each as `app_user` under row security, on
 * the pools it opens itself, and its mail goes over SMTP to a mail server in
 * this process. So it is the mail server that says who was written to.
 *
 *  - the active owners and admins of an organisation are told once that a
 *    migration stops copying, and nobody else is: nobody who left, nobody who
 *    has not joined, and nobody of the organisation beside it;
 *  - what was said is on that organisation's own audit log, which is why the
 *    next morning says it to nobody;
 *  - a mail the server would not take is owed, and the next morning sends it;
 *  - a slower cadence goes the same morning, in a mail of its own;
 *  - the question keep or finish goes once a month, *Keep* answers it on the
 *    same audit log, and a step to once a day is said in it and not beside it.
 *
 * Handed its database (`an-integration-test-is-handed-its-database`): it reads
 * `TEST_DATABASE_URL`, derives both roles' URLs from it, sets them before the
 * job is imported, and puts them back after. The database is shared and the job
 * visits every organisation in it, so every mail counted is one to this file's
 * own two.
 *
 * UUID family: 0189f2c0-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Pool } from 'pg';
import { withTenant } from '@openmig/ledger';
import { keepMigration, readKeepOrFinish } from '@openmig/managed';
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

const P = '0189f2c0-e29b-41d4-a716-4466554400';
const JANSEN = { tenant: `${P}01`, account: `${P}11`, box: `${P}21`, at: 'jansen-0189f2c0.example.test', locale: 'nl' };
const BESIDE = { tenant: `${P}02`, account: `${P}12`, box: `${P}22`, at: 'beside-0189f2c0.example.test', locale: 'en' };
const ORGANISATIONS = [JANSEN, BESIDE] as const;
type Organisation = (typeof ORGANISATIONS)[number];

/** JANSEN's own: one stops tomorrow, and one was switched over an hour ago. */
const STOPS = { id: `${P}31`, name: 'Gmail naar Soverin' };
const JUST_OVER = { id: `${P}32`, name: 'Drive naar Nextcloud' };
/** BESIDE's: one that stops tomorrow too, and one that nobody looks at. */
const OWED = { id: `${P}33`, name: 'Outlook to Soverin' };
const QUIET = { id: `${P}34`, name: 'Gmail to Fastmail' };
/** JANSEN's: copied whole 40 days ago, and nobody has looked since. */
const DONE_LONG_AGO = { id: `${P}35`, name: 'Dropbox naar Nextcloud' };

const mailServer = aMailServer();

/** The job asks nothing of the runner it runs on. */
const NOTHING_ASKED: JobRunnerPort = {
  name: 'pg-boss',
  enqueue: () => Promise.reject(new Error('the morning enqueues nothing')),
  enqueueAndWait: () => Promise.reject(new Error('the morning waits for nothing')),
  verdict: () => Promise.reject(new Error('the morning asks after no run')),
  cancel: () => Promise.reject(new Error('the morning cancels no run')),
};

let owner: Pool;
let run: (payload: unknown, context: RunContext) => Promise<unknown>;
let mornings = 0;

/** One morning, as the runner starts it: what it came to, and the mails it sent to anybody of these two. */
async function aMorning(): Promise<{ readonly came: Morning; readonly told: readonly Mail[] }> {
  const before = mailServer.taken.length;
  mornings += 1;
  const came = (await run({}, { runId: `0189f2c0-morning-${mornings}`, runner: NOTHING_ASKED })) as Morning;
  const ours = (address: string) => ORGANISATIONS.some((o) => address.endsWith(`@${o.at}`));
  return { came, told: mailServer.taken.slice(before).filter((mail) => mail.to.some(ours)) };
}

/** Whom a mail about this organisation goes to, and nobody else. */
const ownersAndAdmins = (of: Organisation) => [`admin@${of.at}`, `owner@${of.at}`];
const wentTo = (mail: Mail | undefined) => [...(mail?.to ?? [])].sort();

/** One of an organisation's migrations, copying these data types; each was copied whole `completed` days ago, where that is given. */
async function migration(of: Organisation, one: { id: string; name: string }, domains: readonly string[], completed?: number): Promise<void> {
  await owner.query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, name, status) VALUES ($1, $2, $3, $4, 'active')`, [
    one.id,
    of.tenant,
    of.box,
    one.name,
  ]);
  for (const domain of domains) {
    await owner.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [of.tenant, one.id, domain]);
    if (completed === undefined) continue;
    await owner.query(
      `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at)
       VALUES ($1, $2, $3, 'completed', now() - make_interval(days => $4))`,
      [of.tenant, one.id, domain, completed],
    );
  }
}

/** Its data types went over the switch so many hours ago, and copy for 72. */
async function switchedOver(of: Organisation, one: { id: string }, hoursAgo: number): Promise<void> {
  await owner.query(`UPDATE mailbox_mapping SET status = 'cutover' WHERE id = $1`, [one.id]);
  await owner.query(
    `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at)
     SELECT tenant_id, mapping_id, domain, 'cutover', now() FROM scope_selection WHERE mapping_id = $1`,
    [one.id],
  );
  await owner.query(
    `INSERT INTO cutover_state (tenant_id, mapping_id, state, grace_period_hours, copies_through_grace, grace_period_started_at)
     VALUES ($1, $2, 'GRACE_PERIOD', 72, true, now() - make_interval(hours => $3))`,
    [of.tenant, one.id, hoursAgo],
  );
}

const forgetTheRows = () => owner.query('DELETE FROM tenant WHERE id = ANY($1::uuid[])', [ORGANISATIONS.map((o) => o.tenant)]);

beforeAll(async () => {
  owner = new Pool({ connectionString: PG });
  await forgetTheRows();
  for (const o of ORGANISATIONS) {
    await owner.query(`INSERT INTO tenant (id, name, status, settings) VALUES ($1, 'Familie Jansen', 'active', $2)`, [
      o.tenant,
      { notifications: { locale: o.locale } },
    ]);
    for (const [who, role, status] of [
      ['owner', 'owner', 'active'],
      ['admin', 'admin', 'active'],
      ['left', 'owner', 'removed'],
      ['asked', 'admin', 'invited'],
    ]) {
      await owner.query(`INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES ($1, $2, $3, $4, $5)`, [
        o.tenant,
        `${who}-0189f2c0`,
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
  }
  await migration(JANSEN, STOPS, ['email', 'calendar']);
  await migration(JANSEN, JUST_OVER, ['file']);
  await owner.query(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, 'Anna')`, [`${P}41`, JANSEN.tenant]);
  await owner.query(`INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1, $2, $3)`, [STOPS.id, `${P}41`, JANSEN.tenant]);

  vi.stubEnv('APP_DATABASE_URL', urlWith((url) => Object.assign(url, { username: 'app_user', password: 'app_password' })));
  vi.stubEnv('SYSTEM_DATABASE_URL', urlWith((url) => url.searchParams.set('options', '-c role=ownpace_system')));
  vi.stubEnv('SMTP_HOST', '127.0.0.1');
  vi.stubEnv('SMTP_PORT', String(await mailServer.listen()));
  vi.stubEnv('NOTIFY_FROM', 'ownpace@example.test');
  vi.stubEnv('NOTIFY_TO', 'operator@example.test');
  vi.stubEnv('WEB_URL', 'https://app.example.test');
  // Free looks once a day whatever the cadence, outside the Alpha.
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  ({ managedCadenceEmailRun: run } = await import('./managed-cadence-email.ts'));
}, 120_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  await mailServer.close();
  await forgetTheRows();
  await owner.end();
});

describe('the morning job, on its own pools and over SMTP', () => {
  it('tells an organisation’s owners and admins, once, that a migration stops copying', async () => {
    await switchedOver(JANSEN, STOPS, 48);
    await switchedOver(JANSEN, JUST_OVER, 1);

    const { came, told } = await aMorning();
    expect(told.map((mail) => wentTo(mail))).toEqual([ownersAndAdmins(JANSEN)]);
    expect(came.grace.sent).toBeGreaterThanOrEqual(1);
    // In the organisation's language: whose, which data types and at what time, and the page to choose on.
    expect(told[0]!.text).toContain('Migratie: Gmail naar Soverin\nPersoon: Anna\n');
    expect(told[0]!.text).toMatch(/\n {2}- e-mail: .+ UTC\n {2}- agenda: .+ UTC\n/);
    expect(told[0]!.text).toContain(`https://app.example.test/mappings/${STOPS.id}/finish`);

    // Said on the organisation's own audit log, a line for each data type.
    const { rows } = await owner.query(
      `SELECT tenant_id, actor, detail ->> 'mappingId' AS migration, detail ->> 'domain' AS domain
         FROM audit_log WHERE action = 'grace_end_said' AND tenant_id = ANY($1::uuid[]) ORDER BY 4`,
      [ORGANISATIONS.map((o) => o.tenant)],
    );
    expect(rows).toEqual(
      ['calendar', 'email'].map((domain) => ({ tenant_id: JANSEN.tenant, actor: 'system:grace', migration: STOPS.id, domain })),
    );
    expect((await aMorning()).told, 'the next morning').toEqual([]);
  });

  it('owes a mail the mail server would not take, and the next morning sends it, once', async () => {
    await migration(BESIDE, OWED, ['email']);
    await switchedOver(BESIDE, OWED, 48);
    mailServer.taking = false;
    const refused = await aMorning();
    expect(refused.told).toEqual([]);
    expect(refused.came.grace.failed).toBeGreaterThanOrEqual(1);

    mailServer.taking = true;
    const { told } = await aMorning();
    expect(told.map((mail) => wentTo(mail))).toEqual([ownersAndAdmins(BESIDE)]);
    expect(told[0]!.text).toMatch(/Migration: Outlook to Soverin\n[^]*\n {2}- email: .+ UTC\n/);
    expect((await aMorning()).told, 'the morning after it').toEqual([]);
  });

  it('tells of a slower cadence the same morning, in a mail of its own, once', async () => {
    await migration(BESIDE, QUIET, ['email'], 20);
    const { told } = await aMorning();
    expect(told.map((mail) => wentTo(mail))).toEqual([ownersAndAdmins(BESIDE)]);
    expect(told[0]!.text).toContain('Migration: Gmail to Fastmail\n  - Now every 6 hours\n');
    expect((await aMorning()).told, 'the next morning').toEqual([]);
  });

  it('asks whether to keep a migration with nothing left to do, once, in one mail with its slower step', async () => {
    await migration(JANSEN, DONE_LONG_AGO, ['file'], 40);
    await owner.query(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, updated_at)
       VALUES ($1, $2, 'file', 'active', now() - interval '41 days', now() - interval '41 days')`,
      [JANSEN.tenant, DONE_LONG_AGO.id],
    );

    const { came, told } = await aMorning();
    expect(told.map((mail) => wentTo(mail))).toEqual([ownersAndAdmins(JANSEN)]);
    expect(came.keep.sent).toBeGreaterThanOrEqual(1);
    expect(came.in_the_question).toBeGreaterThanOrEqual(1);
    expect(told[0]!.text).toContain('Wilt u deze migratie houden of afronden?');
    // The two dashes are its own lines; an accent is written as the mail carries it.
    expect(told[0]!.text).toMatch(
      /Migratie: Dropbox naar Nextcloud\n {2}- Alles is gekopieerd sinds .+\.\n {2}- We kijken hier nu .+ keer per dag naar wijzigingen\.\n/,
    );
    expect(told[0]!.text).toContain(`https://app.example.test/mappings/${DONE_LONG_AGO.id}`);
    expect((await aMorning()).told, 'the next morning').toEqual([]);

    // *Keep*, as the API writes it, in the organisation's own scope and by its own role.
    const app = new Pool({ connectionString: process.env.APP_DATABASE_URL });
    try {
      const standing = await withTenant(app, JANSEN.tenant, (db) => readKeepOrFinish(db, JANSEN.tenant, new Date()));
      expect(standing.map((one) => one.mappingId)).toEqual([DONE_LONG_AGO.id]);
      const kept = await withTenant(app, JANSEN.tenant, (db) =>
        keepMigration(db, JANSEN.tenant, DONE_LONG_AGO.id, 'owner-0189f2c0', new Date()),
      );
      expect(kept.kind).toBe('kept');
      expect(await withTenant(app, JANSEN.tenant, (db) => readKeepOrFinish(db, JANSEN.tenant, new Date()))).toEqual([]);
    } finally {
      await app.end();
    }
    const { rows } = await owner.query(
      `SELECT action, actor FROM audit_log WHERE tenant_id = $1 AND detail ->> 'mappingId' = $2 ORDER BY at`,
      [JANSEN.tenant, DONE_LONG_AGO.id],
    );
    expect(rows).toEqual([
      { action: 'keep_or_finish_asked', actor: 'system:keep-or-finish' },
      { action: 'migration_kept', actor: 'owner-0189f2c0' },
    ]);
  });
});
