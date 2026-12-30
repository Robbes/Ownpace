// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A YEAR NOBODY CONFIRMED (terms §8, *We do not bill beyond twelve months
 * without your explicit confirmation*; workplan 0189 T21; the owner,
 * 2026-12-30: *"Ja, bouw de twee beloften uit paragraaf 8"*, and on what
 * happens without an answer: the copying stops and the migration counts no
 * more, with a mail a month before, a week before, and on the day itself).
 *
 * Which month a choice stands for, and what stops, is the managed edition's
 * rule (`twelve-months.unit.test.ts`), and the mails word for word are
 * `a-year-without-a-confirmation.unit.test.ts` in `@openmig/shared`. Here it is
 * the two jobs: which morning says it, to whom and how often, and that the
 * hourly month task stops before it counts, so the thirteenth month is never
 * invoiced.
 *
 * PGlite as `app_user`, both migration chains, the jobs' own functions with the
 * channel replaced by a list. The year is March 2025 to February 2026, behind
 * the database's own clock.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';
import { pgliteDriver, runMigrations, withTenant, type LedgerDriver } from '@openmig/ledger';
import { MIGRATION_KEPT, readStops, runManagedMigrations } from '@openmig/managed';
import { log, type NotificationLocale, type NotificationMessage } from '@openmig/shared';
import { theMorning, type CadenceSend } from './managed-cadence-email.ts';
import { monthOfOrganisation, stopOfOrganisation } from './managed-month-invoices.ts';

// UUID family 0189c5e1-…, unused elsewhere in the repo.
const P = '0189c5e1-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const OTHER = `${P}02`;
const CONN = `${P}11`;
const BOX = `${P}21`;
const OTHER_CONN = `${P}12`;
const OTHER_BOX = `${P}22`;
const MAIL = `${P}31`;
const FILES = `${P}32`;
const OTHERS = `${P}33`;
const ANNA = `${P}41`;

const STARTED = '2025-03-15T10:00:00Z';
const FIRST_MORNING = '2026-02-01T07:30:00Z';
const LAST_WEEK = '2026-02-22T07:30:00Z';
const LAST_HOUR = '2026-02-28T23:23:00Z';
const THE_DAY = '2026-03-01T07:30:00Z';

let driver: LedgerDriver;

async function q<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(sql, params)).rows;
  } finally {
    await conn.release();
  }
}

/** Every message the channel was handed, with whom. */
let sent: Array<{ to: readonly string[]; locale: NotificationLocale; message: NotificationMessage }> = [];
const send: CadenceSend = async (to, locale, message) => {
  sent.push({ to, locale, message });
};
const refused: CadenceSend = async () => {
  throw new Error('the mail server refused it');
};

/** A morning while invoices are made, unless said, and the subjects it sent. */
async function morning(
  at: string,
  over: { readonly channel?: CadenceSend | null; readonly invoicing?: boolean; readonly organisations?: readonly string[] } = {},
) {
  sent = [];
  const came = await theMorning(
    driver as unknown as Pool,
    over.organisations ?? [TENANT],
    new Date(at),
    (over.channel === undefined ? send : over.channel) ?? undefined,
    over.invoicing ?? true,
  );
  return { came, subjects: sent.map((m) => m.message.subject) };
}

const stop = (at = LAST_HOUR) => stopOfOrganisation(driver as unknown as Pool, TENANT, new Date(at));
const stands = async (at: string) => (await withTenant(driver, TENANT, (db) => readStops(db, TENANT, new Date(at)))).length;

async function migration(
  id: string,
  name: string,
  over: { readonly tenant?: string; readonly box?: string; readonly state?: 'active' | 'continuous' } = {},
): Promise<void> {
  const tenant = over.tenant ?? TENANT;
  const state = over.state ?? 'active';
  await q(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name, schedule) VALUES ($1,$2,$3,$4,$5,'0 * * * *')`,
    [id, tenant, over.box ?? BOX, state, name],
  );
  await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'email',true)`, [tenant, id]);
  await q(
    `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, updated_at) VALUES ($1,$2,'email',$3,$4,$4)`,
    [tenant, id, state, STARTED],
  );
  await q(
    `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at, first_completed_at) VALUES ($1,$2,'email','completed',$3,$3)`,
    [tenant, id, '2025-03-20T10:00:00Z'],
  );
}

const keptOn = (id: string, at: string) =>
  q(`INSERT INTO audit_log (tenant_id, actor, action, entity, detail, at) VALUES ($1,'u-owner',$2,'mapping',$3::jsonb,$4)`, [
    TENANT,
    MIGRATION_KEPT,
    JSON.stringify({ mappingId: id }),
    at,
  ]);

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
  vi.stubEnv('OWNPACE_STAGE', '');
  vi.stubEnv('WEB_URL', 'https://app.example.test');
  for (const table of ['audit_log', 'mailbox_mapping', 'tenant_member', 'data_allowance', 'tier_pick', 'occupancy_peak', 'platform_pause', 'invoice']) {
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
  for (const tenant of [TENANT, OTHER]) {
    await q(
      `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis, consented_at)
       VALUES ($1,'tier','small',500,5,'u-owner','pick',$2)`,
      [tenant, STARTED],
    );
    await q(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by, picked_at) VALUES ($1,'small',5,'u-owner',$2)`, [tenant, STARTED]);
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('it is said a month before, a week before, and on the day', () => {
  it('to the active owners and admins, in one mail for all of them, with the day and where it is answered', async () => {
    await migration(MAIL, 'Gmail naar Soverin');
    await migration(FILES, 'Drive naar Nextcloud');
    expect((await morning('2026-01-31T07:30:00Z')).subjects).not.toContain('Ownpace — deze migraties stoppen op 1 maart 2026');
    const { came, subjects } = await morning(FIRST_MORNING);
    expect(subjects).toEqual(['Ownpace — deze migraties stoppen op 1 maart 2026']);
    expect(came.stops).toEqual({ none: 0, sent: 1, no_channel: 0, no_recipients: 0, failed: 0 });
    expect([...sent[0]!.to].sort()).toEqual(['admin@example.invalid', 'owner@example.invalid']);
    expect(sent[0]!.locale).toBe('nl');
    const { body } = sent[0]!.message;
    expect(body).toContain('Migratie: Drive naar Nextcloud\n  - Voor het laatst bevestigd op 15 maart 2025.\n');
    expect(body).toContain('Migratie: Gmail naar Soverin\n');
    expect(body).toContain('meetelt voor uw pakket, deze maand Klein.');
    expect(body).toContain('\nhttps://app.example.test/decisions\n');
  });

  it('about one, by whose it is, with its own page; and the month’s question leaves it to this mail', async () => {
    await migration(MAIL, 'Gmail naar Soverin');
    await q('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [MAIL, ANNA, TENANT]);
    const { came, subjects } = await morning(FIRST_MORNING);
    expect(subjects).toEqual(['Ownpace — de migratie van Anna stopt op 1 maart 2026']);
    expect(came.keep.none).toBe(1);
    expect(sent[0]!.message.body).toContain(`\nhttps://app.example.test/mappings/${MAIL}\n`);
  });

  it('once each: nothing on the mornings between, once more in the last week, and nothing after that', async () => {
    await migration(MAIL, 'Gmail naar Soverin');
    const stopsOn = 'Ownpace — een migratie stopt op 1 maart 2026';
    expect((await morning(FIRST_MORNING)).subjects).toEqual([stopsOn]);
    for (const day of ['02', '10', '21']) expect((await morning(`2026-02-${day}T07:30:00Z`)).subjects, day).toEqual([]);
    expect((await morning(LAST_WEEK)).subjects).toEqual([stopsOn]);
    for (const day of ['23', '28']) expect((await morning(`2026-02-${day}T07:30:00Z`)).subjects, day).toEqual([]);
  });

  it('and on the day it stopped, once, with how to go on', async () => {
    await migration(MAIL, 'Gmail naar Soverin');
    await q('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [MAIL, ANNA, TENANT]);
    await migration(FILES, 'Agenda na de overstap', { state: 'continuous' });
    await morning(FIRST_MORNING);
    expect((await stop()).length).toBe(2);
    const { came, subjects } = await morning(THE_DAY);
    expect(subjects).toEqual(['Ownpace — deze migraties zijn gestopt']);
    expect(came.stopped.sent).toBe(1);
    const { body } = sent[0]!.message;
    expect(body).toContain('Deze migraties zijn gestopt op 1 maart 2026.');
    expect(body).toContain('  - Persoon: Anna\n  - Verdergaan: kies Controleer en start op de pagina van de migratie.\n');
    expect(body).toContain('Migratie: Agenda na de overstap\n  - Verdergaan: kies Blijven kopiëren op de pagina Afronden.\n');
    expect(body).toContain('\nhttps://app.example.test/mappings\n');
    expect((await morning('2026-03-02T07:30:00Z')).subjects).toEqual([]);
  });

  it('each by the day it stopped: one whose mail is still owed is not said to have stopped a month later', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => {});
    await migration(MAIL, 'Gmail naar Soverin');
    await migration(FILES, 'Drive naar Nextcloud');
    await keptOn(FILES, '2025-04-10T10:00:00Z');
    await morning(FIRST_MORNING);
    expect(await stop()).toEqual([MAIL]);
    await morning(THE_DAY, { channel: refused });
    expect(await stop('2026-03-31T23:23:00Z')).toEqual([FILES]);
    await morning('2026-04-01T07:30:00Z');
    const about = (name: string) => sent.filter((m) => m.message.body.includes(name)).map((m) => m.message.body.split('\n')[0]);
    expect(about('Gmail naar Soverin')).toEqual([expect.stringContaining('is gestopt op 1 maart 2026.')]);
    expect(about('Drive naar Nextcloud')).toEqual([expect.stringContaining('is gestopt op 1 april 2026.')]);
  });

  it('one that stopped alone opens the page where it goes on', async () => {
    await migration(FILES, 'Agenda na de overstap', { state: 'continuous' });
    await morning(FIRST_MORNING);
    await stop();
    await morning(THE_DAY);
    expect(sent[0]!.message.body).toContain(`\nhttps://app.example.test/mappings/${FILES}/finish\n`);
  });

  it('nobody is told once somebody chose: the question goes, and with it the mails', async () => {
    await migration(MAIL, 'Gmail naar Soverin');
    await morning(FIRST_MORNING);
    await keptOn(MAIL, '2026-02-10T10:00:00Z');
    expect((await morning(LAST_WEEK)).subjects).toEqual([]);
    expect(await stop()).toEqual([]);
    expect((await morning(THE_DAY)).subjects).toEqual([]);
  });
});

describe('a mail that did not go', () => {
  it('is owed: the next morning sends it, and the day stands in the app meanwhile', async () => {
    const said = vi.spyOn(log, 'error').mockImplementation(() => {});
    await migration(MAIL, 'Gmail naar Soverin');
    const { came } = await morning(FIRST_MORNING, { channel: refused });
    expect(came.stops.failed).toBe(1);
    expect(said.mock.calls.map((c) => String(c[0]))).toEqual([expect.stringContaining(`organisation ${TENANT}: which migrations stop`)]);
    expect(await stands(FIRST_MORNING)).toBe(1);
    expect((await morning('2026-02-02T07:30:00Z')).subjects).toHaveLength(1);
  });

  it('for weeks is one mail in the last week, and no second the day after', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => {});
    await migration(MAIL, 'Gmail naar Soverin');
    await morning(FIRST_MORNING, { channel: refused });
    expect((await morning('2026-02-23T07:30:00Z')).subjects).toHaveLength(1);
    expect((await morning('2026-02-24T07:30:00Z')).subjects).toEqual([]);
  });

  it('where nothing can be sent, it stands in the app and is said in the log, and it stops all the same', async () => {
    const said = vi.spyOn(log, 'warn').mockImplementation(() => {});
    await migration(MAIL, 'Gmail naar Soverin');
    expect((await morning(FIRST_MORNING, { channel: null })).came.stops.no_channel).toBe(1);
    expect(said.mock.calls.map((c) => String(c[0]))).toEqual([expect.stringContaining(`organisation ${TENANT}: a migration stops`)]);
    expect(await stands(FIRST_MORNING)).toBe(1);
    expect((await stop()).length).toBe(1);
    await q(`UPDATE tenant_member SET status = 'removed'`);
    expect((await morning(THE_DAY)).came.stopped.no_recipients).toBe(1);
  });
});

describe('only while invoices are made', () => {
  it('nothing is said, recorded or stopped while nobody is invoiced', async () => {
    await migration(MAIL, 'Gmail naar Soverin');
    const { came, subjects } = await morning(FIRST_MORNING, { invoicing: false });
    // The month's question goes on: that one is for everybody.
    expect(subjects).toEqual(['Ownpace — een migratie houden of afronden?']);
    expect(came.stops).toEqual({ none: 0, sent: 0, no_channel: 0, no_recipients: 0, failed: 0 });
    expect(await stands(FIRST_MORNING)).toBe(0);
    expect(await stop()).toEqual([]);
  });

  it('one organisation that cannot be read keeps no other from its mail', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => {});
    await migration(OTHERS, 'Van iemand anders', { tenant: OTHER, box: OTHER_BOX });
    const { came, subjects } = await morning(FIRST_MORNING, { organisations: ['no-organisation-at-all', OTHER] });
    expect(subjects).toEqual(['Ownpace — een migratie stopt op 1 maart 2026']);
    expect(sent[0]!.to).toEqual(['elsewhere@example.invalid']);
    expect(came.stops).toMatchObject({ sent: 1, failed: 1 });
  });
});

describe('the month after it is not invoiced', () => {
  const invoiced = async () => (await q<{ reference: string }>('SELECT reference FROM invoice ORDER BY reference')).map((r) => r.reference.slice(-13));
  const theMonth = (at: string) => monthOfOrganisation(driver as unknown as Pool, TENANT, new Date(at));

  it('the last run of a month stops it, so the first of the next counts nothing', async () => {
    await migration(MAIL, 'Gmail naar Soverin');
    expect((await theMonth('2026-02-01T00:23:00Z')).kind).toBe('made');
    await morning(FIRST_MORNING);
    expect(await stop('2026-02-28T22:23:00Z')).toEqual([]);
    expect(await stop(LAST_HOUR)).toEqual([MAIL]);
    // The month that ends stays as it was billed, and the next bills nothing.
    expect((await theMonth(LAST_HOUR)).kind).toBe('in_step');
    expect((await theMonth('2026-03-01T00:23:00Z')).kind).toBe('free');
    expect(await invoiced()).toEqual(['2026-02-small']);
  });

  it('where somebody kept it, the next month is invoiced as ever', async () => {
    await migration(MAIL, 'Gmail naar Soverin');
    await morning(FIRST_MORNING);
    await keptOn(MAIL, '2026-02-10T10:00:00Z');
    expect(await stop()).toEqual([]);
    expect((await theMonth('2026-03-01T00:23:00Z')).kind).toBe('made');
    expect(await invoiced()).toEqual(['2026-03-small']);
  });
});
