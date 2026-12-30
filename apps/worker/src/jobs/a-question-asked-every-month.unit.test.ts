// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A QUESTION ASKED EVERY MONTH (terms §8, *We do not bill you for inattention*;
 * workplan 0189 T21; the owner, 2026-12-30: *"Ja, bouw de twee beloften uit
 * paragraaf 8"*, and on how often: every month until there is an answer).
 *
 * On which migrations the question stands is the managed edition's rule
 * (`keep-or-finish.unit.test.ts`), and what the mail says word for word is
 * `a-question-keep-or-finish.unit.test.ts` in `@openmig/shared`. Here it is
 * what the morning job adds: one mail for all of them, once in 30 days, owed
 * until it went, and no second mail the same morning about the same migration.
 *
 * PGlite as `app_user`, both migration chains, the job's own functions with the
 * channel replaced by a list of what it was handed.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';
import { pgliteDriver, runMigrations, withTenant, type LedgerDriver } from '@openmig/ledger';
import { KEEP_OR_FINISH_ASKED, keepMigration, runManagedMigrations } from '@openmig/managed';
import { log, type NotificationLocale, type NotificationMessage } from '@openmig/shared';
import { theMorning, type CadenceSend } from './managed-cadence-email.ts';

// UUID family 0189c4e1-…, unused elsewhere in the repo.
const P = '0189c4e1-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const OTHER = `${P}02`;
const CONN = `${P}11`;
const BOX = `${P}21`;
const OTHER_CONN = `${P}12`;
const OTHER_BOX = `${P}22`;
const MAIL = `${P}31`;
const FILES = `${P}32`;
const THIRD = `${P}33`;
const OTHERS = `${P}34`;
const ANNA = `${P}41`;

const DAY = 24 * 60 * 60_000;
/** Now, since the audit log dates what it is told by the database's own clock. */
const TODAY = new Date();
const daysAgo = (n: number) => new Date(TODAY.getTime() - n * DAY);
const inDays = (n: number) => new Date(TODAY.getTime() + n * DAY);

let driver: LedgerDriver;

async function q<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(sql, params)).rows;
  } finally {
    await conn.release();
  }
}

/** Every message the channel was handed, with whom and in which language. */
let sent: Array<{ to: readonly string[]; locale: NotificationLocale; message: NotificationMessage }> = [];
const send: CadenceSend = async (to, locale, message) => {
  sent.push({ to, locale, message });
};
const subjects = () => sent.map((m) => m.message.subject);

const morning = (now = TODAY, channel: CadenceSend | null = send, organisations: readonly string[] = [TENANT]) =>
  theMorning(driver as unknown as Pool, organisations, now, channel ?? undefined);

const recorded = async () =>
  (await q<{ actor: string; m: string }>(
    `SELECT actor, detail ->> 'mappingId' AS m FROM audit_log WHERE action = $1 ORDER BY at, m`,
    [KEEP_OR_FINISH_ASKED],
  )).map((r) => [r.actor, r.m]);

/** A running migration whose mail was copied on the day given, on a schedule its owner chose unless said. */
async function copied(
  id: string,
  name: string,
  at: Date,
  over: { readonly tenant?: string; readonly box?: string; readonly automatic?: boolean } = {},
): Promise<void> {
  const tenant = over.tenant ?? TENANT;
  await q(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name, schedule) VALUES ($1,$2,$3,'active',$4,$5)`,
    [id, tenant, over.box ?? BOX, name, over.automatic ? null : '0 * * * *'],
  );
  await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'email',true)`, [tenant, id]);
  await q(
    `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, updated_at) VALUES ($1,$2,'email','active',$3,$3)`,
    [tenant, id, new Date(at.getTime() - DAY)],
  );
  await q(
    `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at, first_completed_at) VALUES ($1,$2,'email','completed',$3,$4)`,
    [tenant, id, TODAY, at],
  );
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  for (const [id, conn, box] of [
    [TENANT, CONN, BOX],
    [OTHER, OTHER_CONN, OTHER_BOX],
  ]) {
    await q(`INSERT INTO tenant (id, name, settings) VALUES ($1, 'Familie Jansen', '{"notifications":{"locale":"nl"}}'::jsonb)`, [id]);
    await q(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1, $2, 'source', 'imap', 'i', '{}'::jsonb, 'connected')`,
      [conn, id],
    );
    await q(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1, $2, $3, 'user', 'm@example.invalid')`, [
      box,
      id,
      conn,
    ]);
  }
  await q(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, 'Anna')`, [ANNA, TENANT]);
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  sent = [];
  vi.stubEnv('OWNPACE_STAGE', 'beta');
  vi.stubEnv('WEB_URL', 'https://app.example.test');
  for (const table of ['audit_log', 'mailbox_mapping', 'tenant_member', 'data_allowance', 'tier_pick', 'occupancy_peak', 'platform_pause']) {
    await q(`DELETE FROM ${table}`);
  }
  await q(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES
       ($1,'u-owner','owner@example.invalid','owner','active'),
       ($1,'u-admin','admin@example.invalid','admin','active'),
       ($1,'u-gone','gone@example.invalid','owner','removed'),
       ($2,'u-elsewhere','elsewhere@example.invalid','owner','active')`,
    [TENANT, OTHER],
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('the mail', () => {
  it('goes to the active owners and admins, one for every migration the question stands on, in their language', async () => {
    await copied(MAIL, 'Gmail naar Soverin', daysAgo(40));
    await copied(FILES, 'Drive naar Nextcloud', daysAgo(31));
    await copied(THIRD, 'Net gekopieerd', daysAgo(3));
    const { keep } = await morning();
    expect(keep).toMatchObject({ sent: 1, failed: 0 });
    expect(sent).toHaveLength(1);
    const [mail] = sent;
    expect([...mail!.to].sort()).toEqual(['admin@example.invalid', 'owner@example.invalid']);
    expect(mail!.locale).toBe('nl');
    expect(mail!.message.subject).toBe('Ownpace — deze migraties houden of afronden?');
    expect(mail!.message.body).toContain('Gmail naar Soverin');
    expect(mail!.message.body).toContain('Drive naar Nextcloud');
    expect(mail!.message.body).not.toContain('Net gekopieerd');
    expect(mail!.message.body).toContain('\nhttps://app.example.test/decisions\n');
    expect(mail!.message.body).toContain('Dit kost u niets.');
    expect(await recorded()).toEqual([
      ['system:keep-or-finish', MAIL],
      ['system:keep-or-finish', FILES],
    ]);
  });

  it('about one migration names whose it is, opens its own page, and names the plan it counts for', async () => {
    await copied(MAIL, 'Gmail naar Soverin', daysAgo(40));
    await q('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [MAIL, ANNA, TENANT]);
    await q(
      `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis, consented_at)
       VALUES ($1,'tier','small',500,5,'u-owner','pick',$2)`,
      [TENANT, daysAgo(40)],
    );
    await q(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by, picked_at) VALUES ($1,'small',5,'u-owner',$2)`, [
      TENANT,
      daysAgo(40),
    ]);
    await morning();
    expect(subjects()).toEqual(['Ownpace — de migratie van Anna houden of afronden?']);
    expect(sent[0]!.message.body).toContain(`\nhttps://app.example.test/mappings/${MAIL}\n`);
    expect(sent[0]!.message.body).toContain('telt ze mee voor uw pakket, deze maand Klein.');
  });

  it('goes during the Alpha too, and names no plan', async () => {
    vi.stubEnv('OWNPACE_STAGE', 'alpha');
    await copied(MAIL, 'Gmail naar Soverin', daysAgo(40));
    await morning();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.message.body).toContain('Dit kost u niets.');
  });
});

describe('once in 30 days, for the organisation', () => {
  it('goes again after 30 days without an answer, and on no morning between', async () => {
    await copied(MAIL, 'Gmail naar Soverin', daysAgo(40));
    await morning();
    for (const day of [1, 15, 29]) expect((await morning(inDays(day))).keep).toMatchObject({ asked_lately: 1, sent: 0 });
    expect(sent).toHaveLength(1);
    expect((await morning(inDays(30))).keep.sent).toBe(1);
    expect(sent).toHaveLength(2);
  });

  it('waits for the next one with a migration that joins in between', async () => {
    await copied(MAIL, 'Gmail naar Soverin', daysAgo(40));
    await copied(FILES, 'Drive naar Nextcloud', daysAgo(20));
    await morning();
    expect(sent[0]!.message.body).not.toContain('Drive naar Nextcloud');
    await morning(inDays(12));
    expect(sent).toHaveLength(1);
    await morning(inDays(30));
    expect(sent[1]!.message.body).toContain('Drive naar Nextcloud');
  });

  it('stops for a migration somebody chose to keep', async () => {
    await copied(MAIL, 'Gmail naar Soverin', daysAgo(40));
    await morning();
    const outcome = await withTenant(driver, TENANT, (db) => keepMigration(db, TENANT, MAIL, 'u-owner', TODAY));
    expect(outcome.kind).toBe('kept');
    expect((await morning(inDays(30))).keep).toMatchObject({ none: 1, sent: 0 });
    expect(sent).toHaveLength(1);
  });
});

describe('owed until it went', () => {
  it('goes the next morning when the mail server refused it, and says so by the organisation’s id', async () => {
    const said = vi.spyOn(log, 'error').mockImplementation(() => {});
    await copied(MAIL, 'Gmail naar Soverin', daysAgo(40));
    const refused: CadenceSend = async () => {
      throw new Error('421 try again later');
    };
    expect((await morning(TODAY, refused)).keep).toMatchObject({ failed: 1, sent: 0 });
    expect(said.mock.calls.flat().join(' ')).toContain(TENANT);
    expect(await recorded()).toEqual([]);
    expect((await morning(inDays(1))).keep.sent).toBe(1);
    expect(sent).toHaveLength(1);
  });

  it('is not recorded with no channel, or with nobody to send it to', async () => {
    const warned = vi.spyOn(log, 'warn').mockImplementation(() => {});
    await copied(MAIL, 'Gmail naar Soverin', daysAgo(40));
    expect((await morning(TODAY, null)).keep.no_channel).toBe(1);
    await q(`DELETE FROM tenant_member WHERE tenant_id = $1`, [TENANT]);
    expect((await morning()).keep.no_recipients).toBe(1);
    expect(await recorded()).toEqual([]);
    expect(warned.mock.calls.flat().join(' ')).toContain('nobody was mailed about it (no_channel)');
  });

  it('waits while a hold is on: nothing is copied then, and the mail says that nothing changes', async () => {
    await copied(MAIL, 'Gmail naar Soverin', daysAgo(40));
    await q(`INSERT INTO platform_pause (started_by) VALUES ('test')`);
    expect((await morning()).keep).toMatchObject({ held: 1, sent: 0 });
    await q('DELETE FROM platform_pause');
    expect((await morning(inDays(1))).keep.sent).toBe(1);
  });
});

describe('beside the morning’s other mails', () => {
  // On Free outside the Alpha a migration runs once a day whatever its cadence, and no step is said.
  beforeEach(() => vi.stubEnv('OWNPACE_STAGE', 'alpha'));

  it('says the step to once a day itself, and no second mail does', async () => {
    await copied(MAIL, 'Gmail naar Soverin', daysAgo(30), { automatic: true });
    const { in_the_question, sent: cadenceSent, keep } = await morning();
    expect({ in_the_question, cadenceSent, asked: keep.sent }).toEqual({ in_the_question: 1, cadenceSent: 0, asked: 1 });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.message.body).toContain('We kijken hier nu één keer per dag naar wijzigingen.');
    // Claimed, so no morning after says it again.
    await morning(inDays(1));
    expect(sent).toHaveLength(1);
  });

  it('leaves the cadence its own mail about any other step', async () => {
    await copied(MAIL, 'Gmail naar Soverin', daysAgo(30), { automatic: true });
    await copied(FILES, 'Drive naar Nextcloud', daysAgo(20), { automatic: true });
    await morning();
    expect(subjects()).toEqual([
      'Ownpace — alles is bijgewerkt, dus we doen het wat rustiger aan',
      'Ownpace — een migratie houden of afronden?',
    ]);
    expect(sent[0]!.message.body).not.toContain('Gmail naar Soverin');
    expect(sent[0]!.message.body).toContain('Drive naar Nextcloud');
  });

  it('asked of one organisation keeps the next from nothing, whatever becomes of it', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => {});
    await copied(MAIL, 'Gmail naar Soverin', daysAgo(40));
    await copied(OTHERS, 'Van een ander', daysAgo(40), { tenant: OTHER, box: OTHER_BOX });
    const once: CadenceSend = async (to, locale, message) => {
      if (to.includes('owner@example.invalid')) throw new Error('refused');
      await send(to, locale, message);
    };
    const { keep } = await morning(TODAY, once, [TENANT, OTHER]);
    expect(keep).toMatchObject({ failed: 1, sent: 1 });
    expect(sent[0]!.to).toEqual(['elsewhere@example.invalid']);
    expect(sent[0]!.message.body).toContain('Van een ander');
    expect(sent[0]!.message.body).not.toContain('Gmail naar Soverin');
  });
});
