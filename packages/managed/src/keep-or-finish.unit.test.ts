// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * KEEP IT, OR FINISH IT? (terms §8, *Two commitments*; ADR-0014, *What it will
 * not do*; workplan 0189 T21.) *"We do not bill you for inattention. If a
 * migration is running with nothing to do, we ask you periodically whether you
 * want to keep this migration or finish it; you answer in one click."*
 *
 * The owner, 2026-12-30, on when: 30 days after everything is copied, and an
 * answer *Houden* gives three months of quiet; and for whom: everybody, on
 * Free and during the Alpha too. The mail goes every month until there is an
 * answer, which is the morning job's (`a-question-asked-every-month`, worker).
 *
 * PGlite as `app_user`, both migration chains, on migrations each in a place of
 * its own, asked as the attention read and the job ask.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pgliteDriver, runMigrations, withTenant, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from './migrate-managed.ts';
import { answerAgainFrom, keepMigration, MIGRATION_KEPT, readKeepOrFinish } from './keep-or-finish.ts';

// UUID family 0189c4e0-…, unused elsewhere in the repo.
const P = '0189c4e0-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const OTHER = `${P}02`;
const CONN = `${P}11`;
const BOX = `${P}21`;
const OTHER_CONN = `${P}12`;
const OTHER_BOX = `${P}22`;
const M = `${P}31`;
const SECOND = `${P}32`;
const OTHERS = `${P}33`;
const ANNA = `${P}41`;

const DAY = 24 * 60 * 60_000;
const MINUTE = 60_000;
/** Now, since the audit log dates what it is told by the database's own clock. */
const NOW = new Date();
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);
const later = (days: number) => new Date(NOW.getTime() + days * DAY);

let driver: LedgerDriver;

async function q<R = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(sql, params)).rows;
  } finally {
    await conn.release();
  }
}

type Type = {
  readonly domain?: string;
  /** Its path row's state; null for no row, which never ran. */
  readonly path?: string | null;
  readonly copied?: Date | null;
  readonly stopped?: Date;
  readonly failing?: string;
};

/** A migration as the doors and its passes leave it, with the life its audit log tells. */
async function migration(
  id: string,
  over: {
    readonly status?: string;
    readonly types?: readonly Type[];
    /** What happened to it, oldest first: an action, what it says, and when. */
    readonly life?: ReadonlyArray<readonly [string, Record<string, string>, Date]>;
    readonly tenant?: string;
    readonly box?: string;
    readonly withdrawn?: Date;
    readonly test?: string;
    readonly recentOnly?: boolean;
    readonly name?: string | null;
  } = {},
): Promise<void> {
  const tenant = over.tenant ?? TENANT;
  const status = over.status ?? 'active';
  await q(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name, grant_withdrawn_at, test_marker, source_config_override)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [
      id,
      tenant,
      over.box ?? BOX,
      status,
      over.name === undefined ? 'Gmail to Soverin' : over.name,
      over.withdrawn ?? null,
      over.test ?? null,
      over.recentOnly ? JSON.stringify({ recentOnly: { days: 90, anchor: daysAgo(50).toISOString() } }) : null,
    ],
  );
  for (const type of over.types ?? [{}]) {
    const domain = type.domain ?? 'email';
    const copied = type.copied === undefined ? daysAgo(40) : type.copied;
    await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)`, [tenant, id, domain]);
    if (type.path !== null) {
      await q(
        `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, stopped_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$5)`,
        [tenant, id, domain, type.path ?? status, daysAgo(50), type.stopped ?? null],
      );
    }
    await q(
      `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at, first_completed_at, last_error_category, failed_side)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        tenant,
        id,
        domain,
        type.failing ? 'failed' : copied ? 'completed' : 'in_progress',
        // The last pass got through an hour ago; the first copy finished long before it.
        copied ? new Date(NOW.getTime() - 60 * 60_000) : null,
        copied,
        type.failing ?? null,
        type.failing ? 'source' : null,
      ],
    );
  }
  for (const [action, detail, at] of over.life ?? [['mapping.status', { from: 'paused', to: 'active', via: 'start' }, daysAgo(50)]]) {
    await happened(id, action, detail, at, tenant);
  }
}

const happened = (id: string, action: string, detail: Record<string, string>, at: Date, tenant = TENANT) =>
  q(`INSERT INTO audit_log (tenant_id, actor, action, entity, detail, at) VALUES ($1,'u-owner',$2,'mapping',$3::jsonb,$4)`, [
    tenant,
    action,
    JSON.stringify({ mappingId: id, ...detail }),
    at,
  ]);

/** The questions that stand, each as why and for how many days nothing was left to do. */
const asked = async (now = NOW, stage: string | undefined = 'beta', tenant = TENANT) =>
  (await withTenant(driver, tenant, (db) => readKeepOrFinish(db, tenant, now, stage))).map(
    (one) => `${one.why}, ${Math.round((NOW.getTime() - one.since.getTime()) / DAY)} days`,
  );

const press = (id = M, now = NOW) => withTenant(driver, TENANT, (db) => keepMigration(db, TENANT, id, 'u-owner', now));

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  for (const [id, conn, box] of [
    [TENANT, CONN, BOX],
    [OTHER, OTHER_CONN, OTHER_BOX],
  ]) {
    await q(`INSERT INTO tenant (id, name) VALUES ($1, 'Familie Jansen')`, [id]);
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
  await q('DELETE FROM audit_log');
  await q('DELETE FROM mailbox_mapping');
  await q('DELETE FROM data_allowance');
  await q('DELETE FROM tier_pick');
  await q('DELETE FROM occupancy_peak');
  await q(`UPDATE tenant SET status = 'active'`);
});

describe('a migration with nothing left to do is asked about', () => {
  it('from 30 days after everything was copied, though passes go on getting through', async () => {
    await migration(M, { types: [{ copied: daysAgo(30) }] });
    expect(await asked()).toEqual(['copied, 30 days']);
    expect(await asked(new Date(NOW.getTime() - MINUTE))).toEqual([]);
  });

  it('counts from the last of its data types to be copied, and not while one still is', async () => {
    await migration(M, { types: [{ copied: daysAgo(40) }, { domain: 'file', copied: daysAgo(31) }] });
    await migration(SECOND, { types: [{ copied: daysAgo(40) }, { domain: 'file', copied: null }] });
    expect(await asked()).toEqual(['copied, 31 days']);
  });

  it('is not kept waiting by a data type its owner stopped', async () => {
    await migration(M, { types: [{ copied: daysAgo(40) }, { domain: 'file', copied: null, stopped: daysAgo(35) }] });
    expect(await asked()).toEqual(['copied, 40 days']);
  });

  it('says the last 90 days where only those are copied', async () => {
    await migration(M, { recentOnly: true });
    expect(await asked()).toEqual(['recent_copied, 40 days']);
  });

  it('while it is paused, from 30 days after the pause: it copies nothing and holds its place', async () => {
    const life = [
      ['mapping.status', { from: 'paused', to: 'active', via: 'start' }, daysAgo(50)],
      ['mapping.status', { from: 'active', to: 'paused', via: 'update' }, daysAgo(31)],
    ] as const;
    // Also one whose first copy never finished: nothing is being copied.
    await migration(M, { status: 'paused', types: [{ copied: null }], life });
    expect(await asked()).toEqual(['paused, 31 days']);
    expect(await asked(later(-2))).toEqual([]);
  });

  it('never a draft: it was not started, and holds no place', async () => {
    await migration(M, { status: 'paused', types: [{ path: null, copied: null }], life: [] });
    expect(await asked(later(400))).toEqual([]);
  });

  it('after the switch, where its owner chose to keep copying: three months from that choice', async () => {
    await migration(M, {
      status: 'continuous',
      types: [{ copied: daysAgo(200) }],
      life: [['path.phase', { domain: 'email', from: 'done', to: 'continuous', via: 'update' }, daysAgo(60)]],
    });
    expect(await asked()).toEqual([]);
    const again = answerAgainFrom(daysAgo(60));
    expect(await asked(new Date(again.getTime() - MINUTE))).toEqual([]);
    expect(await asked(again)).toEqual(['kept_copying, 60 days']);
  });
});

describe('a migration in which something is to be done, or nothing runs, is not', () => {
  it('one that waits for its owner to act: that is asked for on its own', async () => {
    await migration(M, { types: [{ failing: 'auth_expired' }] });
    expect(await asked()).toEqual([]);
    // A provider that asks to slow down clears by itself.
    await q('DELETE FROM mailbox_mapping');
    await migration(M, { types: [{ failing: 'rate_limited' }] });
    expect(await asked()).toEqual(['copied, 40 days']);
  });

  it('one whose permission was taken back, a test, one that is switching, one that is finished', async () => {
    await migration(M, { withdrawn: daysAgo(35) });
    await migration(SECOND, { test: 'ownpace-test' });
    expect(await asked()).toEqual([]);
    await q('DELETE FROM mailbox_mapping');
    await migration(M, { status: 'cutover' });
    await migration(SECOND, { status: 'done' });
    expect(await asked()).toEqual([]);
  });

  it('one somebody started again, or changed, in the last 30 days', async () => {
    await migration(M);
    expect(await asked()).toHaveLength(1);
    await happened(M, 'mapping.status', { from: 'paused', to: 'active', via: 'start' }, daysAgo(5));
    expect(await asked()).toEqual([]);
    expect(await asked(later(25))).toEqual(['copied, 40 days']);
  });

  it('one of another organisation, and none of an organisation that is closed', async () => {
    await migration(OTHERS, { tenant: OTHER, box: OTHER_BOX });
    expect(await asked()).toEqual([]);
    expect(await asked(NOW, 'beta', OTHER)).toHaveLength(1);
    await q(`UPDATE tenant SET status = 'closed' WHERE id = $1`, [OTHER]);
    expect(await asked(NOW, 'beta', OTHER)).toEqual([]);
  });
});

describe('the answer', () => {
  it('Keep gives three months of quiet, and then it is asked again', async () => {
    await migration(M);
    const again = answerAgainFrom(NOW);
    expect(await press()).toEqual({ kind: 'kept', askedAgainFrom: again });
    expect(await asked()).toEqual([]);
    expect(await asked(new Date(again.getTime() - MINUTE))).toEqual([]);
    expect(await asked(new Date(again.getTime() + MINUTE))).toEqual(['copied, 40 days']);
  });

  it('is on the organisation’s own audit log, under who gave it', async () => {
    await migration(M);
    await press();
    expect(await q('SELECT actor, entity, detail FROM audit_log WHERE action = $1', [MIGRATION_KEPT])).toEqual([
      { actor: 'u-owner', entity: 'mapping', detail: { mappingId: M } },
    ]);
  });

  it('given twice is one answer, and one nobody asked for is none', async () => {
    await migration(M);
    await press();
    const second = await press(M, later(1));
    expect(second.kind).toBe('nothing_asked');
    const from = second.kind === 'nothing_asked' ? second.askedAgainFrom : null;
    expect(Math.abs((from?.getTime() ?? 0) - answerAgainFrom(NOW).getTime())).toBeLessThan(10 * MINUTE);
    expect(await q('SELECT 1 FROM audit_log WHERE action = $1', [MIGRATION_KEPT])).toHaveLength(1);
    await migration(SECOND, { types: [{ copied: null }] });
    expect(await press(SECOND)).toEqual({ kind: 'nothing_asked', askedAgainFrom: null });
    expect(await press(`${P}99`)).toEqual({ kind: 'not_found' });
  });

  it('three months are months on the calendar, and a short one ends on its last day', () => {
    expect(answerAgainFrom(new Date('2026-12-30T10:00:00Z')).toISOString()).toBe('2027-03-30T10:00:00.000Z');
    expect(answerAgainFrom(new Date('2026-11-30T10:00:00Z')).toISOString()).toBe('2027-02-28T10:00:00.000Z');
  });
});

describe('what the question says', () => {
  const one = async (stage: string | undefined) =>
    (await withTenant(driver, TENANT, (db) => readKeepOrFinish(db, TENANT, NOW, stage)))[0]!;

  it('names the migration and whose it is, in the order the mails list them', async () => {
    await migration(M, { name: 'Gmail to Soverin' });
    await migration(SECOND, { name: 'Another one' });
    await q('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [M, ANNA, TENANT]);
    const all = await withTenant(driver, TENANT, (db) => readKeepOrFinish(db, TENANT, NOW, 'beta'));
    expect(all.map((x) => [x.mappingId, x.name, x.person])).toEqual([
      [M, 'Gmail to Soverin', 'Anna'],
      [SECOND, 'Another one', undefined],
    ]);
  });

  it('names the plan it counts for where the month bills one, and none on Free or during the Alpha', async () => {
    await migration(M);
    expect((await one('beta')).plan).toBeNull();
    // A yes to Small and a pick of it: the month bills it while a migration runs.
    await q(
      `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis, consented_at)
       VALUES ($1,'tier','small',500,5,'u-owner','pick',$2)`,
      [TENANT, daysAgo(40)],
    );
    await q(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by, picked_at) VALUES ($1,'small',5,'u-owner',$2)`, [
      TENANT,
      daysAgo(40),
    ]);
    expect((await one('beta')).plan?.id).toBe('small');
    expect((await one('alpha')).plan).toBeNull();
  });
});

/**
 * THE SAME QUESTION WITH A DAY ON IT (terms §8, the second commitment; the rule
 * is `twelve-months.unit.test.ts`'s). Once the morning said on which day a
 * migration stops, the card says it, and *Keep* is the answer to both.
 */
describe('once the day it stops was said', () => {
  const FIRST_OF_NEXT_MONTH = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth() + 1, 1));
  const day = FIRST_OF_NEXT_MONTH.toISOString().slice(0, 10);
  const questions = () => withTenant(driver, TENANT, (db) => readKeepOrFinish(db, TENANT, NOW, 'beta'));

  /** Started, and its plan ordered, 400 days ago; the day was said this morning. */
  async function aYearAgo(over: Parameters<typeof migration>[1] = {}): Promise<void> {
    await migration(M, { life: [['mapping.status', { from: 'paused', to: 'active', via: 'start' }, daysAgo(400)]], ...over });
    await q('UPDATE path_lifecycle SET first_activated_at = $1, updated_at = $1', [daysAgo(400)]);
    await q(
      `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis, consented_at)
       VALUES ($1,'tier','small',500,5,'u-owner','pick',$2)`,
      [TENANT, daysAgo(400)],
    );
    await q(`INSERT INTO tier_pick (tenant_id, tier_id, price_eur, picked_by, picked_at) VALUES ($1,'small',5,'u-owner',$2)`, [
      TENANT,
      daysAgo(400),
    ]);
    await happened(M, 'confirmation_due', { until: day }, new Date(NOW.getTime() - 60 * MINUTE));
  }

  it('the question says it, beside why nothing is left to do', async () => {
    await aYearAgo();
    const [one] = await questions();
    expect(one).toMatchObject({ mappingId: M, why: 'copied', stopsFrom: FIRST_OF_NEXT_MONTH });
    expect(one?.plan?.id).toBe('small');
  });

  it('it stands also where something is left to do, and says when it was last confirmed', async () => {
    await aYearAgo({ types: [{ copied: null }] });
    const [one, ...more] = await questions();
    expect(more).toEqual([]);
    expect(one).toMatchObject({ mappingId: M, why: 'a_year', stopsFrom: FIRST_OF_NEXT_MONTH });
    expect(Math.round((NOW.getTime() - one!.since.getTime()) / DAY)).toBe(400);
  });

  it('Keep answers it, and says when it is asked again only where nothing is left to do', async () => {
    await aYearAgo();
    expect(await press()).toEqual({ kind: 'kept', askedAgainFrom: answerAgainFrom(NOW) });
    expect(await questions()).toEqual([]);

    await q('DELETE FROM audit_log');
    await q('DELETE FROM mailbox_mapping');
    await q('DELETE FROM data_allowance');
    await q('DELETE FROM tier_pick');
    await aYearAgo({ types: [{ copied: null }] });
    expect(await press()).toEqual({ kind: 'kept', askedAgainFrom: null });
    expect(await questions()).toEqual([]);
    expect(await q('SELECT 1 FROM audit_log WHERE action = $1', [MIGRATION_KEPT])).toHaveLength(1);
  });

  it('no day is said on a question that has none', async () => {
    await migration(M);
    const [one] = await questions();
    expect(one).not.toHaveProperty('stopsFrom');
  });
});
