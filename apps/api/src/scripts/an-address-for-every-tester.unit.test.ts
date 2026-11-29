// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ADDRESS FOR EVERY TESTER, READY FOR BCC (`operator.sh testers`).
 *
 * The Alpha conditions promise the testers a mail before a reset or the end,
 * and after a breach, and the owner writes to them from the support mailbox.
 * Who they are is in live's database, one organisation at a time: the support
 * screens find a person by search, and the people a tester invites never send
 * a request. The owner, 2026-11-29: *"make it easy for me to run and fetch all
 * mailadressess to copy/paste into bcc"*.
 *
 * - every tester's address once, on one line to paste into Bcc: a member who
 *   signed in, whatever their role, and a person whose request was granted and
 *   who has not signed in yet;
 * - left out, and counted: the operators' own addresses, which send the mail,
 *   and people a tester invited who have not joined;
 * - not read: closed organisations, and removed, declined and suspended
 *   members;
 * - one address once, as the access queue compares them (`lower(btrim(…))`);
 * - `--list` names each address's organisation, role and state;
 * - nobody yet is said plainly, with no Bcc line;
 * - a connection row security applies to is refused before anything is read,
 *   and so is an argument the command does not know.
 *
 * Against PGlite, both migration chains applied, over the owner connection as
 * `operator.sh` reaches the database, and as `app_user`, which it refuses.
 * It fails today: `operator.sh testers` does not exist. UUID family
 * 0134e700-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { classifyTesters, describeTesters, runTestersVerb, type ReadRows } from './operator-testers.ts';

const HOME = '0134e700-e29b-41d4-a716-446655440001';
const SECOND = '0134e700-e29b-41d4-a716-446655440002';
const GRANTED = '0134e700-e29b-41d4-a716-446655440003';
const CLOSED = '0134e700-e29b-41d4-a716-446655440004';
const OWN = '0134e700-e29b-41d4-a716-446655440005';
const OPERATOR = 'op-subject-0134e7';

let driver: LedgerDriver;
/** The owner connection, as `operator.sh` composes it: no drop to `app_user`. */
let asOwner: LedgerDriver;

const readOver =
  (d: LedgerDriver): ReadRows =>
  async <R,>(text: string, params?: readonly unknown[]) => {
    const conn = await d.acquire();
    try {
      return (await conn.query<R>(text, params)).rows;
    } finally {
      await conn.release();
    }
  };

/**
 * A connection row security applies to, as the API serves traffic: `app_user`.
 * The PGlite driver drops to it only inside an organisation's transaction
 * (`withTenant`), so this does what that does, without the organisation.
 */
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

async function member(
  tenantId: string,
  userId: string,
  email: string,
  role: string,
  status: string,
  origin = 'invited',
): Promise<void> {
  const joined = status === 'active' ? '2026-12-01T09:00:00Z' : null;
  await sql(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, origin, invited_at, joined_at)
     VALUES ($1, $2, $3, $4, $5, $6, '2026-11-30T09:00:00Z', $7)`,
    [tenantId, userId, email, role, status, origin, joined],
  );
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  asOwner = { ...driver, role: undefined };
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });

  for (const [id, name, status] of [
    [HOME, 'Jansen thuis', 'active'],
    [SECOND, 'Tweede huis', 'active'],
    [GRANTED, 'De Vries', 'active'],
    [CLOSED, 'Gesloten', 'closed'],
    [OWN, 'Eigen test', 'active'],
  ] as const) {
    await sql(`INSERT INTO tenant (id, name, status) VALUES ($1, $2, $3)`, [id, name, status]);
  }
  await sql(`INSERT INTO platform_operator (user_id, email) VALUES ($1, 'owner@example.invalid')`, [OPERATOR]);

  // Two who signed in, one of them stored with a capital and a space.
  await member(HOME, 'sub-anna', 'Anna@Example.invalid ', 'owner', 'active');
  await member(HOME, 'sub-bram', 'bram@example.invalid', 'admin', 'active');
  // The same person in a second organisation: still one address.
  await member(SECOND, 'sub-anna', 'anna@example.invalid', 'owner', 'active');
  // Invited by a tester, not joined: left out, counted.
  await member(HOME, 'pending:0134e700-0000-4000-8000-000000000001', 'carla@example.invalid', 'admin', 'invited');
  // Gone or never in: not read.
  await member(HOME, 'sub-dirk', 'dirk@example.invalid', 'admin', 'removed');
  await member(HOME, 'pending:0134e700-0000-4000-8000-000000000002', 'eva@example.invalid', 'admin', 'declined');
  await member(HOME, 'sub-hans', 'hans@example.invalid', 'admin', 'suspended');
  // Granted by the owner, waiting for a first sign-in: a tester.
  await member(
    GRANTED,
    'pending:0134e700-0000-4000-8000-000000000003',
    'fleur@example.invalid',
    'owner',
    'invited',
    'requested',
  );
  // In a closed organisation: not read.
  await member(CLOSED, 'sub-gijs', 'gijs@example.invalid', 'owner', 'active');
  // The operator's own organisation, by subject and by address.
  await member(OWN, OPERATOR, 'owner@example.invalid', 'owner', 'active');
  await member(SECOND, 'sub-owner-2', ' OWNER@example.invalid', 'admin', 'active');
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

const BCC = 'Anna@Example.invalid, bram@example.invalid, fleur@example.invalid';

describe('every tester, once, on one line for Bcc', () => {
  it('prints the addresses of the testers and nobody else, the Bcc line last', async () => {
    const report = await runTestersVerb([], readOver(asOwner));
    expect(report.exitCode).toBe(0);
    expect(report.lines.at(-1)).toBe(BCC);
    expect(report.lines).toContain('Paste this line into Bcc, never into To or Cc:');
  });

  it('counts what it found and what it left out', async () => {
    const { lines } = await runTestersVerb([], readOver(asOwner));
    expect(lines[0]).toBe('The testers: 3 addresses, in 3 organisations.');
    expect(lines).toContain('  2 signed in, 1 let in who has not signed in yet.');
    expect(lines).toContain(
      "Left out: 1 operator's address (you send the mail); 1 person a tester invited who has not joined yet.",
    );
  });

  it('reads no closed organisation, and no removed, declined or suspended member', async () => {
    const { lines } = await runTestersVerb(['--list'], readOver(asOwner));
    const all = lines.join('\n');
    for (const gone of ['gijs@', 'dirk@', 'eva@', 'hans@', 'carla@', 'owner@', 'OWNER@']) {
      expect(all, gone).not.toContain(gone);
    }
  });
});

describe('--list', () => {
  it('names each address with its organisation, role and state, before the same Bcc line', async () => {
    const { lines, exitCode } = await runTestersVerb(['--list'], readOver(asOwner));
    expect(exitCode).toBe(0);
    expect(lines).toEqual(
      expect.arrayContaining([
        '  Anna@Example.invalid  Jansen thuis  owner  signed in 2026-12-01',
        '  anna@example.invalid  Tweede huis  owner  signed in 2026-12-01',
        '  bram@example.invalid  Jansen thuis  admin  signed in 2026-12-01',
        '  fleur@example.invalid  De Vries  owner  let in 2026-11-30, not signed in yet',
      ]),
    );
    expect(lines.at(-1)).toBe(BCC);
  });
});

describe('nobody yet', () => {
  it('says so, and gives no Bcc line', () => {
    const lines = describeTesters(classifyTesters([]), { list: false });
    expect(lines).toEqual([
      'No testers yet: nobody has signed in to an open organisation, and no request you granted waits for a first sign-in.',
    ]);
  });
});

describe('refusals, before anything is read', () => {
  it('refuses a connection row security applies to: it would see no organisation', async () => {
    const report = await runTestersVerb([], readAsAppUser);
    expect(report.exitCode).toBe(1);
    const text = report.lines.join('\n');
    expect(text).toContain('connected as app_user');
    expect(text).toContain('./deploy/compose/operator.sh testers');
    expect(text).toContain('NOTHING WAS READ.');
    expect(text).not.toContain('@example.invalid');
  });

  it('refuses an argument it does not know', async () => {
    const report = await runTestersVerb(['--all'], readOver(asOwner));
    expect(report.exitCode).toBe(1);
    expect(report.lines.join('\n')).toMatch(/testers takes nothing, or --list/);
  });
});

describe('the command is there to run', () => {
  const ROOT = join(import.meta.dirname, '..', '..', '..', '..');

  it('the wrapper names it, and the api has the script it runs', () => {
    const wrapper = readFileSync(join(ROOT, 'deploy', 'compose', 'operator.sh'), 'utf8');
    expect(wrapper).toContain('./deploy/compose/operator.sh testers [--list]');
    const pkg = JSON.parse(readFileSync(join(ROOT, 'apps', 'api', 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts['operator:testers']).toBe('node src/scripts/operator.ts testers');
  });
});
