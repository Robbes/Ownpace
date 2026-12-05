// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE SERVICE'S OWN TOTALS, FOR THE OPERATOR'S EYES (`operator.sh numbers`,
 * workplan 0184, decision 1).
 *
 * The owner, 2026-12-05, of the insight Ownpace can give its owner: access
 * requests, organisations, members, migration runs and checks, counted, in all
 * and over the last 30 and 7 days.
 *
 * - each state of each is counted, in all and in the two windows, by the time
 *   that says when it happened, from the moment of the read backwards;
 * - the organisations and memberships an operator is in are counted beside
 *   them, so the owner's own tests are not mistaken for testers;
 * - nothing that names anyone is selected, so none can be printed: no name, no
 *   address, no organisation's name, no id;
 * - every statement is a SELECT, and the whole command runs inside a READ ONLY
 *   transaction, which Postgres holds to that;
 * - an empty database is said plainly;
 * - a connection row security applies to is refused before anything is
 *   counted, and so is an argument the command does not know.
 *
 * Against PGlite, both migration chains applied, over the owner connection as
 * `operator.sh` reaches the database, and as `app_user`, which it refuses.
 * It fails today: `operator.sh numbers` does not exist. UUID family
 * 0184b000-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import {
  NUMBERS_SQL,
  NUMBERS_TRANSACTION,
  describeNumbers,
  readNumbers,
  runNumbersVerb,
  type NumbersReport,
  type ReadRows,
} from './operator-numbers.ts';

const HOME = '0184b000-e29b-41d4-a716-446655440001';
const SECOND = '0184b000-e29b-41d4-a716-446655440002';
const OLD = '0184b000-e29b-41d4-a716-446655440003';
const OWN = '0184b000-e29b-41d4-a716-446655440004';
const SOURCE = '0184b000-e29b-41d4-a716-446655440011';
const TARGET = '0184b000-e29b-41d4-a716-446655440012';
const SOURCE_BOX = '0184b000-e29b-41d4-a716-446655440021';
const TARGET_BOX = '0184b000-e29b-41d4-a716-446655440022';
const MAPPING = '0184b000-e29b-41d4-a716-446655440031';
const OPERATOR = 'op-subject-0184b0';

/** The moment of the read, fixed: every row below is placed in days before it. */
const READ_AT = new Date('2026-12-05T12:00:00Z');
const daysAgo = (days: number): string => new Date(READ_AT.getTime() - days * 86_400_000).toISOString();

let driver: LedgerDriver;
/** The owner connection, as `operator.sh` composes it: no drop to `app_user`. */
let asOwner: LedgerDriver;

/** Every read inside the command's one READ ONLY transaction, as operator.ts runs it, and every statement kept. */
function readOnlyOver(d: LedgerDriver, seen: string[] = []): { read: ReadRows; done: () => Promise<void> } {
  let conn: Awaited<ReturnType<LedgerDriver['acquire']>> | null = null;
  const read: ReadRows = async <R,>(text: string, params?: readonly unknown[]) => {
    if (conn === null) {
      conn = await d.acquire();
      await conn.query(NUMBERS_TRANSACTION);
    }
    seen.push(text);
    return (await conn.query<R>(text, params)).rows;
  };
  const done = async (): Promise<void> => {
    if (conn === null) return;
    await conn.query('ROLLBACK');
    await conn.release();
    conn = null;
  };
  return { read, done };
}

/** A connection row security applies to, as the API serves traffic: `app_user`. */
const readAsAppUser: ReadRows = async <R,>(text: string, params?: readonly unknown[]) => {
  const conn = await driver.acquire();
  try {
    await conn.query('BEGIN');
    await conn.query('SET LOCAL ROLE app_user');
    return (await conn.query<R>(text, params)).rows;
  } finally {
    await conn.query('ROLLBACK');
    await conn.release();
  }
};

async function sql(text: string, params: readonly unknown[] = []): Promise<void> {
  const conn = await asOwner.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
}

async function member(tenantId: string, userId: string, email: string, status: string, days: number): Promise<void> {
  const at = daysAgo(days);
  await sql(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, origin, invited_at, joined_at, created_at)
     VALUES ($1, $2, $3, 'admin', $4, 'invited', $5, $6, $5)`,
    [tenantId, userId, email, status, at, status === 'active' ? at : null],
  );
}

async function request(email: string, state: string, days: number, tenantId: string | null = null): Promise<void> {
  await sql(
    `INSERT INTO access_request (email, name, state, tenant_id, decided_by, decided_at, created_at)
     VALUES ($1, 'Somebody Named', $2, $3, $4, $5, $6)`,
    [
      email,
      state,
      tenantId,
      state === 'open' ? null : OPERATOR,
      state === 'open' ? null : daysAgo(days - 1),
      daysAgo(days),
    ],
  );
}

async function run(status: string, days: number): Promise<void> {
  await sql(`INSERT INTO run (tenant_id, mapping_id, kind, status, created_at) VALUES ($1, $2, 'incremental', $3, $4)`, [
    HOME,
    MAPPING,
    status,
    daysAgo(days),
  ]);
}

async function check(state: string, days: number): Promise<void> {
  await sql(
    `INSERT INTO verification_run (tenant_id, mapping_id, state, started_at, finished_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [HOME, MAPPING, state, daysAgo(days), state === 'running' ? null : daysAgo(days)],
  );
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  asOwner = { ...driver, role: undefined };
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

describe('an empty database', () => {
  it('says "none yet" for each kind, and still says the numbers are private', async () => {
    const { read, done } = readOnlyOver(asOwner);
    try {
      const result = await runNumbersVerb([], read, READ_AT);
      expect(result.exitCode).toBe(0);
      expect(result.lines[1]).toMatch(/^PRIVATE:/);
      expect(result.lines.filter((l) => l === '  none yet')).toHaveLength(5);
      expect(result.lines.join('\n')).not.toMatch(/of these|an operator's own/);
    } finally {
      await done();
    }
  });
});

describe('a database with people, organisations, runs and checks in it', () => {
  let report: NumbersReport;
  const seen: string[] = [];

  beforeAll(async () => {
    for (const [id, name, status, days] of [
      [HOME, 'Jansen thuis', 'active', 3],
      [SECOND, 'Tweede huis', 'active', 10],
      [OLD, 'Oud en gesloten', 'closed', 40],
      [OWN, 'Eigen test', 'active', 2],
    ] as const) {
      await sql(`INSERT INTO tenant (id, name, status, created_at) VALUES ($1, $2, $3, $4)`, [id, name, status, daysAgo(days)]);
    }
    await sql(`INSERT INTO platform_operator (user_id, email) VALUES ($1, 'owner@example.invalid')`, [OPERATOR]);

    await member(HOME, 'sub-anna', 'anna@example.invalid', 'active', 3);
    await member(HOME, 'pending:0184b000-0000-4000-8000-000000000001', 'bram@example.invalid', 'invited', 1);
    await member(SECOND, 'sub-carla', 'carla@example.invalid', 'active', 10);
    await member(OLD, 'sub-dirk', 'dirk@example.invalid', 'removed', 40);
    // The owner's own test organisation, by subject; and the owner's address in a tester's one.
    await member(OWN, OPERATOR, 'owner@example.invalid', 'active', 2);
    await member(SECOND, 'sub-owner-elsewhere', 'Owner@Example.invalid ', 'active', 9);

    await request('erik@example.invalid', 'open', 1);
    await request('fleur@example.invalid', 'granted', 5, HOME);
    await request('gert@example.invalid', 'declined', 20);
    await request('hanna@example.invalid', 'declined', 45);

    await sql(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES
         ($1, $3, 'source', 'imap', 'a source', '{}'::jsonb, 'connected'),
         ($2, $3, 'target', 'jmap', 'a target', '{}'::jsonb, 'connected')`,
      [SOURCE, TARGET, HOME],
    );
    await sql(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES
         ($1, $3, $4, 'user', 'anna@example.invalid'),
         ($2, $3, $5, 'user', 'anna@target.example.invalid')`,
      [SOURCE_BOX, TARGET_BOX, HOME, SOURCE, TARGET],
    );
    await sql(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status)
       VALUES ($1, $2, $3, $4, 'active')`,
      [MAPPING, HOME, SOURCE_BOX, TARGET_BOX],
    );
    await run('succeeded', 2);
    await run('succeeded', 35);
    await run('failed', 8);
    await run('queued', 0.5);
    await check('done', 4);
    await check('failed', 12);
    await check('running', 0.1);

    const { read, done } = readOnlyOver(asOwner, seen);
    try {
      report = await readNumbers(read, READ_AT);
    } finally {
      await done();
    }
  });

  it('counts each state in all, in the last 30 days and in the last 7, by when it happened', () => {
    expect(report.accessRequests).toEqual([
      { state: 'declined', all: 2, last30: 1, last7: 0 },
      { state: 'granted', all: 1, last30: 1, last7: 1 },
      { state: 'open', all: 1, last30: 1, last7: 1 },
    ]);
    expect(report.organisations).toEqual([
      { state: 'active', all: 3, last30: 3, last7: 2 },
      { state: 'closed', all: 1, last30: 0, last7: 0 },
    ]);
    expect(report.members).toEqual([
      { state: 'active', all: 4, last30: 4, last7: 2 },
      { state: 'invited', all: 1, last30: 1, last7: 1 },
      { state: 'removed', all: 1, last30: 0, last7: 0 },
    ]);
    expect(report.runs).toEqual([
      { state: 'failed', all: 1, last30: 1, last7: 0 },
      { state: 'queued', all: 1, last30: 1, last7: 1 },
      { state: 'succeeded', all: 2, last30: 1, last7: 1 },
    ]);
    expect(report.checks).toEqual([
      { state: 'done', all: 1, last30: 1, last7: 1 },
      { state: 'failed', all: 1, last30: 1, last7: 0 },
      { state: 'running', all: 1, last30: 1, last7: 1 },
    ]);
  });

  it("counts the operators' own organisations and memberships beside them, by subject or by address", () => {
    expect(report.organisationsWithAnOperator).toBe(2);
    expect(report.operatorMemberships).toBe(2);
  });

  it('prints a line per state, a sum where there are more, and the two operator lines', () => {
    const text = describeNumbers(report).join('\n');
    expect(text).toContain("Live's numbers, read 2026-12-05 12:00 UTC. Read only: nothing was written.");
    expect(text).toMatch(/\n {2}declined\s+2\s+1\s+0\n/);
    expect(text).toMatch(/\n {2}together\s+4\s+3\s+2\n/);
    expect(text).toContain('  of these, 2 with an operator in them (your own tests among them)');
    expect(text).toContain("  of the active and let-in ones, 2 an operator's own");
  });

  it('prints nothing that names anyone: no name, address, organisation or id', () => {
    const text = describeNumbers(report).join('\n');
    for (const never of [
      '@',
      'example.invalid',
      'Somebody Named',
      'Jansen',
      'Tweede',
      'Eigen test',
      'sub-',
      'pending:',
      OPERATOR,
      '0184b000',
    ]) {
      expect(text, never).not.toContain(never);
    }
  });

  it('selects nothing that could name anyone: every statement returns states and counts only', () => {
    expect(seen).toHaveLength(Object.keys(NUMBERS_SQL).length);
    for (const text of seen) {
      expect(text.trimStart()).toMatch(/^SELECT /);
      const selected = text.slice(text.indexOf('SELECT') + 6, text.indexOf('FROM'));
      expect(selected).not.toMatch(/email|name|user_id|\bid\b|note|organisation|address/i);
    }
  });

  it('runs whole inside a READ ONLY transaction, which refuses a write', async () => {
    const { read, done } = readOnlyOver(asOwner);
    try {
      expect((await runNumbersVerb([], read, READ_AT)).exitCode).toBe(0);
      await expect(read('INSERT INTO platform_operator (user_id, email) VALUES ($1, $2)', ['x', 'y'])).rejects.toThrow(
        /read-only transaction/,
      );
    } finally {
      await done();
    }
  });
});

describe('what it refuses, before anything is counted', () => {
  it('refuses a connection row security applies to, which would count none', async () => {
    const result = await runNumbersVerb([], readAsAppUser, READ_AT);
    expect(result.exitCode).toBe(1);
    expect(result.lines.join('\n')).toContain('NOTHING WAS COUNTED.');
  });

  it('refuses an argument', async () => {
    const seen: string[] = [];
    const result = await runNumbersVerb(['--all'], async <R,>(text: string) => {
      seen.push(text);
      return [] as R[];
    }, READ_AT);
    expect(result.exitCode).toBe(1);
    expect(result.lines[0]).toMatch(/^numbers takes nothing/);
    expect(seen).toEqual([]);
  });
});
