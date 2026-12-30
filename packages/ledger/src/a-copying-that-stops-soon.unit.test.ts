// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A COPYING THAT STOPS SOON (workplan 0189 T22, finding F34), on PGlite as
 * `app_user`.
 *
 * After a switch a data type goes on copying until its grace period ends, and
 * then it stops by itself (0128 T2). `readCopyingStopsBefore` names those that
 * stop before a given moment while nobody chose, for the mail that says so in
 * time. `readGraceEndedWithoutAChoice` names them afterwards, for the summary.
 *
 * Named is only what a reader would miss: a data type that is still in its
 * cutover, that copies because of it, and that nobody stopped, ended or kept.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { pgliteDriver } from './pglite-driver.ts';
import { runMigrations } from './migrate.ts';
import { withTenant } from './db.ts';
import type { LedgerDriver } from './driver.ts';
import { readCopyingStopsBefore } from './an-ending-per-data-type.ts';

// UUID family 0189f2a0-…, unused elsewhere in the repo.
const P = '0189f2a0-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const CONNECTION = `${P}02`;
const MAILBOX = `${P}03`;
const MAPPING = `${P}04`;
const GONE = `${P}05`;

const NOW = new Date('2026-12-30T07:30:00Z');
/** The end of tomorrow, as the morning job asks. */
const BEFORE = new Date('2027-01-01T00:00:00Z');
const at = (iso: string) => new Date(iso);

let driver: LedgerDriver;

async function query(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<Record<string, unknown>>(text, params)).rows;
  } finally {
    conn.release();
  }
}

/** A cutover ledger that began at `began`, of `domain` or the whole migration. */
async function aCutover(
  domain: string | null,
  began: string,
  { state = 'GRACE_PERIOD', copies = true, hours = 72 }: { state?: string; copies?: boolean; hours?: number } = {},
): Promise<void> {
  await query(
    `INSERT INTO cutover_state (tenant_id, mapping_id, domain, state, grace_period_hours, copies_through_grace,
                                grace_period_started_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [TENANT, MAPPING, domain, state, hours, copies, state === 'GRACE_PERIOD' ? began : null, began],
  );
}

/** The migration in `status`, its data types at `rows`, and no cutover ledger yet. */
async function place(status: string, rows: Record<string, string>, stopped: readonly string[] = []) {
  await query(`UPDATE mailbox_mapping SET status = $2 WHERE id = $1`, [MAPPING, status]);
  await query(`DELETE FROM path_lifecycle WHERE mapping_id = $1`, [MAPPING]);
  await query(`DELETE FROM cutover_state WHERE mapping_id = $1`, [MAPPING]);
  for (const [domain, state] of Object.entries(rows)) {
    await query(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, stopped_at)
       VALUES ($1, $2, $3, $4, now(), $5)`,
      [TENANT, MAPPING, domain, state, stopped.includes(domain) ? '2026-12-29T00:00:00Z' : null],
    );
  }
}

const read = (mapping = MAPPING, now = NOW, before = BEFORE) =>
  withTenant(driver, TENANT, (db) => readCopyingStopsBefore(db, TENANT, mapping, { now, before }));

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'graces', 'active')`, [TENANT]);
  await query(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
     VALUES ($1, $2, 'source', 'imap', 'fixture', 'connected', '{}'::jsonb)`,
    [CONNECTION, TENANT],
  );
  await query(
    `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address)
     VALUES ($1, $2, $3, 'src', 'a@example.test')`,
    [MAILBOX, TENANT, CONNECTION],
  );
  await query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $3, 'cutover')`, [
    MAPPING,
    TENANT,
    MAILBOX,
  ]);
  for (const domain of ['email', 'calendar', 'file']) {
    await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [
      TENANT,
      MAPPING,
      domain,
    ]);
  }
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  await place('cutover', { email: 'cutover', calendar: 'cutover', file: 'cutover' });
});

describe('the data types whose copying stops by itself before a moment', () => {
  it('names each with when its period began and when it ends, by the whole migration’s ledger or its own', async () => {
    await aCutover(null, '2026-12-28T10:04:00Z'); // ends on the 31st at 10:04
    await aCutover('calendar', '2026-12-28T10:30:00Z');
    expect(await read()).toEqual({
      stops: [
        { domain: 'email', since: at('2026-12-28T10:04:00Z'), until: at('2026-12-31T10:04:00Z') },
        { domain: 'calendar', since: at('2026-12-28T10:30:00Z'), until: at('2026-12-31T10:30:00Z') },
        { domain: 'file', since: at('2026-12-28T10:04:00Z'), until: at('2026-12-31T10:04:00Z') },
      ],
      partly: false,
    });
  });

  it('leaves out one that ends later, and says that part of it goes on', async () => {
    await aCutover(null, '2026-12-28T10:04:00Z');
    await aCutover('file', '2026-12-29T10:04:00Z'); // ends on 1 January
    const { stops, partly } = await read();
    expect(stops.map((s) => s.domain)).toEqual(['email', 'calendar']);
    expect(partly).toBe(true);
  });

  it('names none where it has ended already, where there is none, or for a migration that is gone', async () => {
    expect(await read()).toEqual({ stops: [], partly: false });
    await aCutover(null, '2026-12-27T07:00:00Z'); // ended half an hour ago
    expect(await read()).toEqual({ stops: [], partly: false });
    expect(await read(GONE)).toEqual({ stops: [], partly: false });
  });

  it('names none that made its choice, and one still copying as before its switch goes on', async () => {
    await place('cutover', { email: 'done', calendar: 'continuous', file: 'cutover' });
    await aCutover(null, '2026-12-28T10:04:00Z');
    expect(await read()).toMatchObject({ stops: [{ domain: 'file' }], partly: true });

    // One data type switched over, by its own ledger; the rest copies as before.
    await place('active', { email: 'cutover', calendar: 'active', file: 'active' });
    await aCutover('email', '2026-12-28T10:04:00Z');
    expect(await read()).toMatchObject({ stops: [{ domain: 'email' }], partly: true });
  });

  it('names none that does not copy: stopped by its owner, or paused when it was switched over', async () => {
    await place('cutover', { email: 'cutover', calendar: 'cutover', file: 'cutover' }, ['email']);
    await aCutover(null, '2026-12-28T10:04:00Z');
    expect((await read()).stops.map((s) => s.domain)).toEqual(['calendar', 'file']);

    await place('cutover', { email: 'cutover', calendar: 'cutover', file: 'cutover' });
    await aCutover(null, '2026-12-28T10:04:00Z', { copies: false });
    expect(await read()).toEqual({ stops: [], partly: false });
  });

  it('reads a switch that is still under way as long as its copying does: from its start', async () => {
    await aCutover(null, '2026-12-28T10:04:00Z', { state: 'CUTOVER_IN_PROGRESS' });
    expect((await read()).stops[0]).toEqual({
      domain: 'email',
      since: at('2026-12-28T10:04:00Z'),
      until: at('2026-12-31T10:04:00Z'),
    });
  });

  it('names none once the period was closed or the switch undone, whatever its hours', async () => {
    for (const state of ['COMPLETED', 'ROLLED_BACK', 'FAILED']) {
      await query(`DELETE FROM cutover_state WHERE mapping_id = $1`, [MAPPING]);
      await aCutover(null, '2026-12-28T10:04:00Z', { state });
      expect(await read(), state).toEqual({ stops: [], partly: false });
    }
  });
});
