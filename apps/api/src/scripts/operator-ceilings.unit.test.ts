// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * `operator.sh ceilings` (workplan 0180 T4): what the command reads from its
 * arguments, what it writes over a real database, and what it prints.
 *
 *  - an organisation's id alone shows where it stands; migrations and data set
 *    the room past its plan, for good or through a day; `--tier` clears it;
 *  - anything else is refused by name before the database is touched: an id
 *    that is not one, a number out of range, a size without its unit or out of
 *    range, a day that is not a day or has passed, a note too long;
 *  - each change is one row and one audit row, in the organisation's own
 *    transaction, and a clear of nothing writes nothing;
 *  - the output says the plan, the room, and the ceilings that apply, the
 *    higher of the two, and names the last day, not the moment after it.
 *
 * PGlite: the owner connection, as `operator.sh` uses it. The names are
 * invented.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { MANAGED_TIERS, allowanceOf, runManagedMigrations } from '@openmig/managed';
import type { Pool } from 'pg';
import {
  OVERRIDE_CLEARED_ACTION,
  OVERRIDE_SET_ACTION,
  dataGbOf,
  describeCeilings,
  parseCeilingsCommand,
  runCeilingsCommand,
} from './operator-ceilings.ts';

// UUID family 0180c000-…, unused elsewhere in the repo.
const TENANT = '0180c000-e29b-41d4-a716-446655440001';
const NOW = new Date('2026-11-30T12:00:00Z');
const large = MANAGED_TIERS.find((t) => t.id === 'large')!;

describe('what the command reads', () => {
  it('shows where an organisation stands, given its id alone', () => {
    expect(parseCeilingsCommand([TENANT], NOW)).toEqual({ kind: 'show', tenantId: TENANT });
    expect(parseCeilingsCommand([TENANT.toUpperCase()], NOW)).toEqual({ kind: 'show', tenantId: TENANT });
  });

  it('sets the room until it is cleared, with a note', () => {
    expect(parseCeilingsCommand([TENANT, '50', '15TB', 'quoted', 'on', '2026-11-30'], NOW)).toEqual({
      kind: 'set',
      tenantId: TENANT,
      paths: 50,
      // A TB is 1,024 GB, as every size is counted (the owner, 2026-12-29).
      dataGb: 15360,
      until: null,
      note: 'quoted on 2026-11-30',
    });
  });

  it('sets the room through a day, UTC: until the start of the next', () => {
    expect(parseCeilingsCommand([TENANT, '30', '800GB', '--until', '2026-12-31'], NOW)).toEqual({
      kind: 'set',
      tenantId: TENANT,
      paths: 30,
      dataGb: 800,
      until: new Date('2027-01-01T00:00:00.000Z'),
      note: null,
    });
    expect(parseCeilingsCommand([TENANT, '30', '8tb', '--until', '2026-11-30'], NOW)).toMatchObject({ kind: 'set', dataGb: 8192 });
  });

  it('reads a size with its unit as whole GB, a TB being 1,024 of them', () => {
    // The owner, 2026-12-29: *"use the same: 1,024 MB is 1 GB"*.
    expect(dataGbOf('15TB')).toBe(15360);
    expect(dataGbOf('1.5TB')).toBe(1536);
    // A part of a TB that is no whole number of GB is the nearest whole one:
    // by the thousand every tenth of a TB was whole, and by 1,024 few are.
    expect(dataGbOf('1.1TB')).toBe(1126);
    expect(dataGbOf('0.001TB')).toBe(1);
    expect(dataGbOf('750GB')).toBe(750);
    for (const not of ['15', '15 TB', '1.5GB', 'TB', '-1TB', 'lots']) expect(dataGbOf(not), not).toBeUndefined();
  });

  it('clears it with --tier', () => {
    expect(parseCeilingsCommand([TENANT, '--tier'], NOW)).toEqual({ kind: 'clear', tenantId: TENANT });
  });

  it('refuses what is not one, by name, before anything is read', () => {
    const refused = (args: string[]) => (parseCeilingsCommand(args, NOW) as { error?: string }).error ?? '';

    expect(refused([])).toMatch(/needs an organisation's id/);
    expect(refused(['acme'])).toMatch(/needs an organisation's id/);
    for (const n of ['0', '1001', '2.5', '-3', 'many']) {
      expect(refused([TENANT, n, '15TB']), n).toMatch(/a whole number from 1 to 1000/);
    }
    for (const size of [undefined, '15', '0GB', '1001TB', '1.5GB']) {
      const args = size === undefined ? [TENANT, '50'] : [TENANT, '50', size];
      expect(refused(args), String(size)).toMatch(/The data is a size with its unit/);
    }
    expect(refused([TENANT, '50', '15TB', '--until'])).toMatch(/--until takes a day/);
    expect(refused([TENANT, '50', '15TB', '--until', '2026-02-30'])).toMatch(/--until takes a day/);
    expect(refused([TENANT, '50', '15TB', '--until', '2026-11-29'])).toMatch(/has already passed/);
    expect(refused([TENANT, '50', '15TB', 'x'.repeat(201)])).toMatch(/at most 200 characters/);
    expect(refused([TENANT, '--tier', 'now'])).toMatch(/--tier takes nothing after it/);
  });
});

describe('what it prints', () => {
  it('says the plan, and that the plan’s ceilings apply, without a room', () => {
    expect(describeCeilings({ name: 'Example Works BV', allowance: allowanceOf([]), override: undefined }, NOW)).toEqual([
      'Example Works BV: on Free, 12 migrations at the same time and 150 GB of data.',
      "Applies now: 12 migrations at the same time and 150 GB of data, the higher of the plan's and the room's.",
    ]);
  });

  it('says the room, its last day, the ceilings that apply and who set it', () => {
    const until = new Date('2027-01-01T00:00:00.000Z');
    const room = { paths: 150, dataGb: 15360, until };
    const lines = describeCeilings(
      {
        name: 'Example Works BV',
        allowance: allowanceOf([{ kind: 'tier', tierId: 'large', bandGb: large.dataGb }], room),
        override: { ...room, setBy: 'operator.sh ops@host', setAt: new Date('2026-11-30T09:00:00Z'), note: 'quoted past Large' },
      },
      NOW,
    );
    expect(lines).toEqual([
      'Example Works BV: on Large, 120 migrations at the same time and 6 TB of data.',
      'Room set past it, through 2026-12-31, UTC: 150 at the same time and 15 TB.',
      // What the room also does since 2026-12-25: the create door reads it.
      'While it stands, the organisation may also have 150 migrations that are not finished, where that is more than this deployment’s number (MAX_MIGRATIONS_PER_ORGANISATION).',
      "Applies now: 150 migrations at the same time and 15 TB of data, the higher of the plan's and the room's.",
      'Set by operator.sh ops@host on 2026-11-30: quoted past Large',
    ]);
  });

  it('says a room set before a TB was 1,024 GB in the GB it holds', () => {
    // `15TB` wrote 15000 until 2026-12-29. The row keeps its number, and the
    // line says that number: *14.6 TB* would be a size nobody typed.
    const room = { paths: 150, dataGb: 15000, until: null };
    const lines = describeCeilings(
      {
        name: 'Example Works BV',
        allowance: allowanceOf([{ kind: 'tier', tierId: 'large', bandGb: large.dataGb }], room),
        override: { ...room, setBy: 'operator.sh ops@host', setAt: new Date('2026-11-30T09:00:00Z'), note: null },
      },
      NOW,
    );
    expect(lines[1]).toBe('Room set past it, until cleared: 150 at the same time and 15000 GB.');
    expect(lines.join('\n')).toContain('and 15000 GB of data, the higher of');
  });

  it('says so when the room has ended', () => {
    const until = new Date('2026-11-01T00:00:00.000Z');
    const lines = describeCeilings(
      {
        name: 'Example Works BV',
        allowance: allowanceOf([]),
        override: { paths: 50, dataGb: 15000, until, setBy: 'operator.sh ops@host', setAt: new Date('2026-10-01T00:00:00Z'), note: null },
      },
      NOW,
    );
    expect(lines.at(-1)).toBe('It has ended; the plan’s ceilings apply.');
    // A room that ended raises no cap, so nothing says that it does.
    expect(lines.join('\n')).not.toContain('may also have');
  });
});

describe('what it writes, over the owner connection', () => {
  let driver: LedgerDriver;
  /** The command takes a `pg` Pool; the PGlite driver answers the calls `withTenant` makes of one. */
  const pool = () => driver as unknown as Pool;

  async function owner(sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
    const conn = await driver.acquire();
    try {
      return ((await conn.query(sql, params)) as { rows: Array<Record<string, unknown>> }).rows;
    } finally {
      await conn.release();
    }
  }

  beforeAll(async () => {
    driver = pgliteDriver();
    await runMigrations({ driver, logger: () => {} });
    await runManagedMigrations({ driver, logger: () => {} });
    await owner(`INSERT INTO tenant (id, name) VALUES ($1, 'Ceilings BV')`, [TENANT]);
    await owner(
      `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by) VALUES ($1, 'tier', 'large', 6144, 40, 'x')`,
      [TENANT],
    );
  }, 120_000);

  afterAll(async () => {
    await driver?.end();
  });

  it('sets the room with an audit row, and shows the ceilings it gives', async () => {
    const command = parseCeilingsCommand([TENANT, '150', '15TB', '--until', '2026-12-31', 'quoted'], NOW);
    if ('error' in command) throw new Error(command.error);
    const now = await runCeilingsCommand(pool(), command, 'operator.sh test', NOW);
    expect(now.allowance).toMatchObject({ tier: { id: 'large' }, paths: 150, ceilingGb: 15360 });
    expect(now.override).toMatchObject({ paths: 150, dataGb: 15360, setBy: 'operator.sh test', note: 'quoted' });
    const audit = await owner(`SELECT action, actor, detail FROM audit_log WHERE tenant_id = $1 ORDER BY at`, [TENANT]);
    expect(audit).toEqual([
      { action: OVERRIDE_SET_ACTION, actor: 'operator', detail: { paths: 150, dataGb: 15360, until: '2027-01-01T00:00:00.000Z' } },
    ]);
  });

  it('replaces the room on a second set, with a second audit row', async () => {
    const command = parseCeilingsCommand([TENANT, '130', '10TB'], NOW);
    if ('error' in command) throw new Error(command.error);
    const now = await runCeilingsCommand(pool(), command, 'operator.sh test', NOW);
    expect(now.allowance).toMatchObject({ paths: 130, ceilingGb: 10240, room: { paths: 130, dataGb: 10240, until: null } });
    expect(await owner(`SELECT count(*)::int AS n FROM ceiling_override WHERE tenant_id = $1`, [TENANT])).toEqual([{ n: 1 }]);
    expect(await owner(`SELECT count(*)::int AS n FROM audit_log WHERE tenant_id = $1`, [TENANT])).toEqual([{ n: 2 }]);
  });

  it('clears it with an audit row, and a clear of nothing writes nothing', async () => {
    const clear = parseCeilingsCommand([TENANT, '--tier'], NOW);
    if ('error' in clear) throw new Error(clear.error);
    const now = await runCeilingsCommand(pool(), clear, 'operator.sh test', NOW);
    expect(now.allowance).toMatchObject({ tier: { id: 'large' }, paths: 120, ceilingGb: 6144, room: null });
    expect(now.override).toBeUndefined();
    await runCeilingsCommand(pool(), clear, 'operator.sh test', NOW);
    const audit = await owner(`SELECT action, detail FROM audit_log WHERE tenant_id = $1 ORDER BY at`, [TENANT]);
    expect(audit.map((a) => a.action)).toEqual([OVERRIDE_SET_ACTION, OVERRIDE_SET_ACTION, OVERRIDE_CLEARED_ACTION]);
    expect(audit.at(-1)!.detail).toEqual({ paths: 130, dataGb: 10240 });
  });

  it('writes nothing for an id that names no organisation', async () => {
    const command = parseCeilingsCommand(['0180c000-e29b-41d4-a716-4466554400ff', '50', '15TB'], NOW);
    if ('error' in command) throw new Error(command.error);
    await expect(runCeilingsCommand(pool(), command, 'operator.sh test', NOW)).rejects.toThrow(/No organisation/);
    expect(await owner(`SELECT count(*)::int AS n FROM ceiling_override`)).toEqual([{ n: 0 }]);
  });
});
