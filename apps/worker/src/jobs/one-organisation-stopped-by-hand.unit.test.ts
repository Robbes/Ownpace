// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE ORGANISATION, STOPPED BY HAND (workplan 0143 T2d's step in
 * docs/incident-runbook.md, "When a tester reports trouble with their data").
 *
 * Since 2026-12-24 an operator holds an organisation from its support page
 * (managed migration 0075), and the runbook has the same hold as one statement
 * for when the app cannot be reached, with the statement that lifts it. The
 * longer step is kept for a live from before alpha.43, whose database has no
 * such table.
 *
 * That step stops every migration of one organisation at once, as the database's
 * owner. Until 2026-12-23 its list asked for the statuses `active` and
 * `continuous` only, `PASS_RUNNING_STATES`, and the tick starts passes for more
 * than those: a migration in `cutover` whose grace period still copies, and one
 * past it that keeps a data type copying. Each went on after the step, in the
 * incident it was meant to stop. A `continuous` one moved to `cutover` went on
 * too while its own grace period was open. And a draft (`paused`, never run)
 * starts by itself when the person it is for gives access, once a migration of
 * theirs was ever started (`start-when-granted.ts`).
 *
 * So this file takes the statements out of the runbook and runs them, on real
 * Postgres (PGlite) with both migration chains, and asks the tick's own query
 * (`ACTIVE_MAPPINGS_SQL`) before and after:
 *
 *   - every migration the tick would start is on the list the step makes;
 *   - after the step the tick starts none of that organisation's, every pass
 *     under way stops at its next look (`whyThePassStops`), and another
 *     organisation's migrations still start;
 *   - no migration came out of it in a state from which *Start sync* would bring
 *     the deletion detector back: none after its cutover is `paused` (0117 D4);
 *   - no link of theirs can land a grant any more, and another organisation's can;
 *   - the way back the runbook gives, from what the list said, makes the tick
 *     start exactly what it started before.
 *
 * And of the hold by hand: the tick passes that organisation by and no other,
 * every pass of theirs under way stops, a second one is refused rather than
 * written beside it, and after the lift nothing of theirs has changed.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { createPgliteDb, runMigrations, type LedgerDriver, type PgDatabase } from '@openmig/ledger';
import { BILLABLE_RUN_KINDS, heldOrganisations, readOrganisationHold, runManagedMigrations } from '@openmig/managed';
import { FAILURE_WINDOW_MINUTES, SELF_HEALING_CATEGORIES } from '@openmig/orchestration/failing-backoff';
import { PASS_RUNNING_STATES, UNREAD_NOTE_PREFIX, asMappingId, asTenantId, isAfterCutover } from '@openmig/shared';
import { whyThePassStops } from './stopping-a-pass.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

// UUID family 0143d200-…, unused elsewhere in the repo.
const id = (n: number): string => `0143d200-e29b-41d4-a716-${String(446655440000 + n)}`;
const STOPPED = asTenantId(id(1));
const OTHER = asTenantId(id(2));

interface Case {
  readonly status: string;
  /** Its cutover's grace period: still copying, over, or no cutover at all. */
  readonly grace?: 'open' | 'over';
  /** Its data types' own rows. */
  readonly paths?: Readonly<Record<string, string>>;
}
/** One migration in each state, and in every way a `cutover` can still copy. */
const CASES: Readonly<Record<string, Case>> = {
  active: { status: 'active', paths: { email: 'active', file: 'active' } },
  'active, its mail cut over on its own and still copying': { status: 'active', grace: 'open', paths: { email: 'cutover', file: 'active' } },
  continuous: { status: 'continuous', grace: 'over', paths: { email: 'continuous', file: 'continuous' } },
  'continuous, chosen while its grace period still ran': { status: 'continuous', grace: 'open', paths: { email: 'continuous', file: 'continuous' } },
  'cutover, copying through its grace period': { status: 'cutover', grace: 'open', paths: { email: 'cutover', file: 'cutover' } },
  'cutover, its grace period over and a data type kept': { status: 'cutover', grace: 'over', paths: { email: 'cutover', file: 'continuous' } },
  'cutover, over': { status: 'cutover', grace: 'over', paths: { email: 'cutover', file: 'cutover' } },
  paused: { status: 'paused', paths: { email: 'paused', file: 'paused' } },
  done: { status: 'done', grace: 'over', paths: { email: 'done', file: 'done' } },
};
const NAMES = Object.keys(CASES);
const mappingOf = (name: string): string => id(100 + NAMES.indexOf(name));
const nameOf = (mapping: string): string => NAMES[Number(mapping.slice(-3)) - 100] ?? mapping;
const OTHERS_MAPPING = id(300);

// ---------------------------------------------------------------------------
// The runbook's statements
// ---------------------------------------------------------------------------

const THE_HOLD = "**If one organisation's migrations have to stop at once,**";
const ONE_BY_ONE = '**On a live from before alpha.43,**';
const AFTER = '4. **Keep the evidence.**';

/** The `sql` blocks between two of the runbook's own phrases, in order. */
function runbookBlocks(after: string, before: string): string[] {
  const text = readFileSync(join(ROOT, 'docs', 'incident-runbook.md'), 'utf8');
  const from = text.indexOf(after);
  const to = text.indexOf(before, from);
  if (from < 0 || to < 0) throw new Error("docs/incident-runbook.md no longer has the step that stops one organisation's migrations");
  return [...text.slice(from, to).matchAll(/^ *```sql\n([\s\S]*?)^ *```$/gm)].map((m) => m[1]!);
}
/** The hold by hand, and its lift. */
const [HOLD = '', LIFT = ''] = runbookBlocks(THE_HOLD, ONE_BY_ONE);
/** One by one: the list, the stop, the links, the way back. */
const [LIST = '', STOP = '', LINKS = '', BACK = ''] = runbookBlocks(ONE_BY_ONE, AFTER);
const forOrg = (sql: string): string => sql.replaceAll('<organisation id>', STOPPED);

// ---------------------------------------------------------------------------
// The database
// ---------------------------------------------------------------------------

let driver: LedgerDriver;
let db: PgDatabase;
let ACTIVE_MAPPINGS_SQL: string;
let STALE_RUN_AFTER_MS: number;

async function query<R = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(text, params)).rows;
  } finally {
    conn.release();
  }
}
/** Every statement of a block, one after the other, as psql would run them. */
async function runBlock(sql: string): Promise<void> {
  for (const statement of sql.replace(/^\s*--.*$/gm, '').split(';').filter((s) => s.trim() !== '')) await query(statement);
}

interface Listed {
  id: string;
  status: string;
  still_copying: string | null;
  kept_copying: string | null;
}
const list = (): Promise<Listed[]> => query<Listed>(forOrg(LIST));

/** What the tick would start now, by the organisation's migrations' names; another's by its id. */
async function theTickStarts(): Promise<string[]> {
  const rows = await query<{ id: string }>(ACTIVE_MAPPINGS_SQL, [
    STALE_RUN_AFTER_MS,
    [...SELF_HEALING_CATEGORIES],
    FAILURE_WINDOW_MINUTES,
    [...BILLABLE_RUN_KINDS],
    [...PASS_RUNNING_STATES],
    UNREAD_NOTE_PREFIX,
  ]);
  return rows.map((r) => nameOf(r.id)).sort();
}

const STARTED_BEFORE = [
  'active',
  'active, its mail cut over on its own and still copying',
  'continuous',
  'continuous, chosen while its grace period still ran',
  'cutover, copying through its grace period',
  'cutover, its grace period over and a data type kept',
];

beforeAll(async () => {
  // The tick and the pass open their pools at import; neither is used here.
  process.env.SYSTEM_DATABASE_URL ??= 'postgres://unused:unused@127.0.0.1:5432/none';
  process.env.APP_DATABASE_URL ??= 'postgres://unused:unused@tick.test.invalid/none';
  const tick = await import('./managed-sync-tick.ts');
  ACTIVE_MAPPINGS_SQL = tick.ACTIVE_MAPPINGS_SQL;
  STALE_RUN_AFTER_MS = tick.STALE_RUN_AFTER_MS;

  ({ db, driver } = await createPgliteDb({}));
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });

  for (const [tenant, n] of [
    [STOPPED, 10],
    [OTHER, 20],
  ] as const) {
    await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'fixture', 'active')`, [tenant]);
    await query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config) VALUES ($1, $2, 'source', 'imap', 'fixture', 'connected', '{}'::jsonb)`, [id(n), tenant]);
    for (const m of [n + 1, n + 2]) {
      await query(`INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address) VALUES ($1, $2, $3, gen_random_uuid()::text, 'a@example.test')`, [id(m), tenant, id(n)]);
    }
    await query(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, 'Someone')`, [id(n + 3), tenant]);
  }
  const place = async (tenant: string, n: number, mapping: string, c: Case): Promise<void> => {
    await query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, mode, pattern) VALUES ($1, $2, $3, $4, $5, 'mirror', 'shared_s')`, [mapping, tenant, id(n + 1), id(n + 2), c.status]);
    for (const [domain, state] of Object.entries(c.paths ?? {})) {
      await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [tenant, mapping, domain]);
      await query(`INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1, $2, $3, $4, now())`, [tenant, mapping, domain, state]);
    }
    if (c.grace) {
      // A data type's own ledger where only it was cut over, else the whole migration's.
      await query(
        `INSERT INTO cutover_state (tenant_id, mapping_id, domain, state, grace_period_hours, copies_through_grace, grace_period_started_at, updated_at)
         SELECT $1, $2, $3, 'GRACE_PERIOD', 72, true, s, s FROM (SELECT now() - $4::interval AS s) t`,
        [tenant, mapping, c.status === 'active' ? 'email' : null, c.grace === 'open' ? '1 hour' : '80 hours'],
      );
    }
  };
  // One pair of mailboxes may carry one migration: each case has its own target.
  for (const [i, name] of NAMES.entries()) {
    await query(`INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address) VALUES ($1, $2, $3, gen_random_uuid()::text, 'a@example.test')`, [id(200 + i), STOPPED, id(10)]);
    await place(STOPPED, 10, mappingOf(name), CASES[name]!);
    await query(`UPDATE mailbox_mapping SET target_mailbox_id = $2 WHERE id = $1`, [mappingOf(name), id(200 + i)]);
  }
  await place(OTHER, 20, OTHERS_MAPPING, CASES['cutover, copying through its grace period']!);
  // Links to give access with: one of each kind, in each organisation.
  for (const [tenant, person, mapping, n] of [
    [STOPPED, id(13), mappingOf('paused'), 400],
    [OTHER, id(23), OTHERS_MAPPING, 410],
  ] as const) {
    for (const [i, purpose] of ['grant', 'view'].entries()) {
      await query(`INSERT INTO person_link (id, tenant_id, person_id, purpose, secret_hash, created_by, expires_at) VALUES ($1, $2, $3, $4, 'x', 'sub-1', now() + interval '7 days')`, [id(n + i), tenant, person, purpose]);
    }
    await query(`INSERT INTO mapping_link (id, tenant_id, mapping_id, purpose, secret_hash, created_by, expires_at) VALUES ($1, $2, $3, 'grant', 'x', 'sub-1', now() + interval '7 days')`, [id(n + 5), tenant, mapping]);
  }
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

describe('the hold on one organisation, by hand, run as the runbook writes it', () => {
  /** What a change to one of their migrations would show. */
  const theirs = () =>
    query(
      `SELECT m.id, m.status, m.updated_at, (SELECT count(*)::int FROM person_link WHERE tenant_id = $1 AND revoked_at IS NULL) AS links
         FROM mailbox_mapping m WHERE m.tenant_id = $1 ORDER BY m.id`,
      [STOPPED],
    );
  const whyEachStops = async (): Promise<Array<string | null>> =>
    Promise.all(STARTED_BEFORE.map((name) => whyThePassStops(driver as unknown as Pool, STOPPED, asMappingId(mappingOf(name)))));

  it('the runbook has the two statements, each naming the organisation', () => {
    expect(runbookBlocks(THE_HOLD, ONE_BY_ONE)).toHaveLength(2);
    for (const block of [HOLD, LIFT]) expect(block, 'a statement without the organisation').toContain('<organisation id>');
  });

  it('the tick passes that organisation by and no other, every pass of theirs stops, and the lift gives back what was there', async () => {
    const before = await theirs();
    expect(await whyEachStops(), 'the fixture is not what this test is about').toEqual(STARTED_BEFORE.map(() => null));

    await runBlock(forOrg(HOLD));
    expect([...(await heldOrganisations(db))]).toEqual([STOPPED]);
    expect(await whyEachStops()).toEqual(STARTED_BEFORE.map(() => 'organisation_held'));
    expect(await whyThePassStops(driver as unknown as Pool, OTHER, asMappingId(OTHERS_MAPPING))).toBeNull();
    // With no sentence typed, what their members read is ours.
    expect((await readOrganisationHold(db, STOPPED))?.message).toBeUndefined();
    // Held already: the runbook says what the database answers, and nothing is written beside the first.
    await expect(runBlock(forOrg(HOLD))).rejects.toThrow(/duplicate key/);

    await runBlock(forOrg(LIFT));
    expect([...(await heldOrganisations(db))]).toEqual([]);
    expect(await whyEachStops()).toEqual(STARTED_BEFORE.map(() => null));
    expect(await theirs(), 'the hold changed something of theirs').toEqual(before);
    expect(await query(`SELECT tenant_id, started_by, ended_by, ended_at IS NOT NULL AS ended FROM organisation_hold`)).toEqual([
      { tenant_id: STOPPED, started_by: 'by hand', ended_by: 'by hand', ended: true },
    ]);
  });
});

describe('the step that stops one organisation, run as the runbook writes it', () => {
  it('the runbook has its four blocks', () => {
    expect(runbookBlocks(ONE_BY_ONE, AFTER)).toHaveLength(4);
    expect(LIST).toMatch(/^\s*SELECT /);
    for (const block of [LIST, STOP, LINKS]) expect(block, 'a statement without the organisation').toContain('<organisation id>');
  });

  it('the list names every migration of it that the tick would start, and only says of one that it is over when it is', async () => {
    expect(await theTickStarts(), 'the fixture is not what this test is about').toEqual([...STARTED_BEFORE, OTHERS_MAPPING].sort());
    const listed = await list();
    const canStart = listed.filter((r) => r.status !== 'cutover' || r.still_copying !== null || r.kept_copying !== null).map((r) => nameOf(r.id));
    expect(canStart.sort()).toEqual([...STARTED_BEFORE].sort());
    const byName = Object.fromEntries(listed.map((r) => [nameOf(r.id), r]));
    expect(byName['active, its mail cut over on its own and still copying']!.still_copying).toBe('email');
    expect(byName['cutover, copying through its grace period']!.still_copying).toBe('all');
    expect(byName['cutover, its grace period over and a data type kept']).toMatchObject({ still_copying: null, kept_copying: 'file' });
    expect(listed.map((r) => nameOf(r.id))).not.toContain('done');
  });

  it('after it the tick starts none of its migrations, a pass under way stops, another organisation goes on, and the way back starts the same ones again', async () => {
    const written = await list();
    await runBlock(forOrg(STOP));
    expect(await theTickStarts()).toEqual([OTHERS_MAPPING]);
    for (const name of STARTED_BEFORE) {
      expect(await whyThePassStops(driver as unknown as Pool, STOPPED, asMappingId(mappingOf(name))), name).toBe('no_longer_runs');
    }
    // 0117 D4: from `paused`, Start sync makes it active, and the source decides what exists again.
    const now = await query<{ id: string; status: string }>(`SELECT id, status FROM mailbox_mapping WHERE tenant_id = $1`, [STOPPED]);
    const paused = now.filter((r) => r.status === 'paused').map((r) => nameOf(r.id));
    expect(paused.filter((name) => isAfterCutover(CASES[name]!.status))).toEqual([]);

    // The way back, from what was written down, for each migration it named.
    for (const row of written) {
      const quoted = (domains: string | null): string => (domains === null ? "''" : domains.split(', ').map((d) => `'${d}'`).join(', '));
      await runBlock(
        BACK.replaceAll('<id>', row.id)
          .replaceAll('<status>', row.status)
          .replaceAll("'<still_copying>'", quoted(row.still_copying))
          .replaceAll("'<kept_copying>'", quoted(row.kept_copying)),
      );
    }
    expect(await theTickStarts()).toEqual([...STARTED_BEFORE, OTHERS_MAPPING].sort());
    expect(await list()).toEqual(written);
  });

  it('no link of theirs can land a grant after it, and the progress page and another organisation\'s links still open', async () => {
    await runBlock(forOrg(LINKS));
    const live = await query<{ link: string }>(
      `SELECT tenant_id || ' ' || purpose AS link FROM (
         SELECT tenant_id, purpose FROM person_link WHERE revoked_at IS NULL
         UNION ALL SELECT tenant_id, purpose || ' (one migration)' FROM mapping_link WHERE revoked_at IS NULL) l ORDER BY 1`,
    );
    expect(live.map((r) => r.link)).toEqual([`${STOPPED} view`, `${OTHER} grant`, `${OTHER} grant (one migration)`, `${OTHER} view`].sort());
  });
});
