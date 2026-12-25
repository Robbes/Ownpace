// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * TWO ROLES: WHAT BECOMES OF A MEMBER AND OF A VIEWER (managed migration
 * 0078; workplan 0137 T7; the owner, 2026-12-25: *"Member to admin"*).
 *
 * The product stopped granting `member` and `viewer` on 2026-09-28, and rows
 * that held one stayed. The owner decided what becomes of them: a member
 * becomes an admin, and a viewer loses access. This applies both chains up to
 * the migration before, writes a database as one could stand on that day,
 * then applies the migration, on PGlite, and holds:
 *
 * - every member is an admin, whatever its state, and the organisation's own
 *   record says so for each one that grants something now or can;
 * - every viewer's row is gone, whatever its state; the links that person
 *   made are ended by the rule a removed member's are, in both tables of
 *   links; and the organisation's own record says so, with how many links,
 *   for each one that granted something;
 * - a person a viewer had said they were is nobody's any more, and stays;
 * - the strays duty's own statement finds each removed viewer, so their
 *   sign-in account is kept the seven days a removed member's is;
 * - owners and admins are as they were, and so is every other organisation's
 *   link and everybody else's;
 * - the column takes the two roles and no other, and a row written without a
 *   role is refused rather than given one; the schema the code writes by says
 *   the same;
 * - applied a second time, it changes nothing.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { createPgliteDb, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import {
  MANAGED_ADVISORY_LOCK_KEY,
  MANAGED_BOOKKEEPING_TABLE,
  managedMigrationsDir,
  runManagedMigrations,
} from './migrate-managed.ts';
import { tenantMember } from './schema-managed.ts';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

// UUID family 0078a2f0-…, unused elsewhere in the repo.
const FAMILY = '0078a2f0-e29b-41d4-a716-44665544';
const HOME = `${FAMILY}0001`;
const OFFICE = `${FAMILY}0002`;
const PERSON = `${FAMILY}0011`;
const PERSON_WHO_GAVE = `${FAMILY}0012`;
const PERSON_AT_THE_OFFICE = `${FAMILY}0013`;
const MIGRATION = `${FAMILY}0021`;
const MIGRATION_SOMEBODY_GAVE_ON = `${FAMILY}0022`;
const MIGRATION_AT_THE_OFFICE = `${FAMILY}0023`;

let driver: LedgerDriver;
let staged: string;

async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as T[];
  } finally {
    conn.release();
  }
}

/** Who stood in the two organisations the day before, by a name, with the row's id once written. */
const BEFORE = [
  // name, organisation, role, state
  ['the owner', HOME, 'owner', 'active'],
  ['an admin', HOME, 'admin', 'active'],
  ['a member', HOME, 'member', 'active'],
  ['a member invited', HOME, 'member', 'invited'],
  ['a member suspended', HOME, 'member', 'suspended'],
  ['a member who declined', HOME, 'member', 'declined'],
  ['a member removed', HOME, 'member', 'removed'],
  ['a viewer', HOME, 'viewer', 'active'],
  ['a viewer invited', HOME, 'viewer', 'invited'],
  ['a viewer suspended', HOME, 'viewer', 'suspended'],
  ['a viewer who declined', HOME, 'viewer', 'declined'],
  ['a viewer removed', HOME, 'viewer', 'removed'],
  ['the office’s only member', OFFICE, 'member', 'active'],
  ['the office’s viewer', OFFICE, 'viewer', 'active'],
] as const;
type Name = (typeof BEFORE)[number][0];
const ids = new Map<Name, string>();
const subject = (name: Name) => `subject of ${name}`;

const links = new Map<string, { table: 'person_link' | 'mapping_link'; id: string }>();
async function link(
  name: string,
  table: 'person_link' | 'mapping_link',
  tenant: string,
  its: string,
  purpose: 'grant' | 'view',
  by: string,
  state: { expires?: string; used?: boolean; revoked?: string } = {},
): Promise<void> {
  const column = table === 'person_link' ? 'person_id' : 'mapping_id';
  const [row] = await q<{ id: string }>(
    `INSERT INTO ${table} (tenant_id, ${column}, purpose, secret_hash, created_by, expires_at, used_at, revoked_at)
     VALUES ($1, $2, $3, 'not-a-real-hash', $4, ${state.expires ?? "now() + interval '7 days'"}, ${state.used ? 'now()' : 'NULL'}, ${state.revoked ?? 'NULL'})
     RETURNING id`,
    [tenant, its, purpose, by],
  );
  links.set(name, { table, id: row!.id });
}

async function switchedOff(): Promise<string[]> {
  const off: string[] = [];
  for (const [name, { table, id }] of links) {
    const [row] = await q<{ off: boolean }>(`SELECT revoked_at IS NOT NULL AS off FROM ${table} WHERE id = $1`, [id]);
    if (row!.off) off.push(name);
  }
  return off.sort();
}

const members = () =>
  q<{ id: string; tenant_id: string; role: string; status: string }>(
    'SELECT id, tenant_id, role, status FROM tenant_member ORDER BY tenant_id, id',
  );
const records = (action: string) =>
  q<{ tenant_id: string; actor: string; entity: string; detail: Record<string, unknown> }>(
    'SELECT tenant_id, actor, entity, detail FROM audit_log WHERE action = $1',
    [action],
  );
const named = (id: unknown): Name | undefined => [...ids].find(([, held]) => held === id)?.[0];

let revokedBefore: string[] = [];
/** The moment before the migration ran, as the database says it, to the microsecond. */
let before0078 = '';

beforeAll(async () => {
  ({ driver } = await createPgliteDb());
  await runMigrations({ driver, logger: () => {} });
  // The managed chain as it stood the day before: every file up to 0077.
  staged = mkdtempSync(join(tmpdir(), 'ownpace-before-0078-'));
  for (const f of readdirSync(managedMigrationsDir()).filter((f) => f.endsWith('.sql') && f < '0078')) {
    copyFileSync(join(managedMigrationsDir(), f), join(staged, f));
  }
  await runMigrations({
    driver,
    logger: () => {},
    migrationsDir: staged,
    bookkeepingTable: MANAGED_BOOKKEEPING_TABLE,
    advisoryLockKey: MANAGED_ADVISORY_LOCK_KEY,
  });

  await q(`INSERT INTO tenant (id, name, status) VALUES ($1, 'Home', 'active'), ($2, 'Office', 'active')`, [HOME, OFFICE]);
  for (const [name, tenant, role, status] of BEFORE) {
    const [row] = await q<{ id: string }>(
      `INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [tenant, subject(name), `${name.replace(/[^a-z]+/g, '-')}@example.test`, role, status],
    );
    ids.set(name, row!.id);
  }
  // The day before, a member was the default: a row written without a role.
  const [byDefault] = await q<{ role: string }>(
    `INSERT INTO tenant_member (tenant_id, user_id, email) VALUES ($1, 'subject by default', 'by-default@example.test') RETURNING role`,
    [OFFICE],
  );
  expect(byDefault!.role).toBe('member');

  await q(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $4, 'Anna'), ($2, $4, 'Ben'), ($3, $5, 'Cor')`, [
    PERSON,
    PERSON_WHO_GAVE,
    PERSON_AT_THE_OFFICE,
    HOME,
    OFFICE,
  ]);
  for (const [migration, tenant] of [
    [MIGRATION, HOME],
    [MIGRATION_SOMEBODY_GAVE_ON, HOME],
    [MIGRATION_AT_THE_OFFICE, OFFICE],
  ] as const) {
    const [account] = await q<{ id: string }>(
      `INSERT INTO connection (tenant_id, role, kind, display_name) VALUES ($1, 'source', 'imap', 'Old mail') RETURNING id`,
      [tenant],
    );
    const [mailbox] = await q<{ id: string }>(`INSERT INTO mailbox (tenant_id, connection_id) VALUES ($1, $2) RETURNING id`, [tenant, account!.id]);
    await q(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id) VALUES ($1, $2, $3)`, [migration, tenant, mailbox!.id]);
  }
  // Two who had said which person they are (managed migration 0061).
  await q(`UPDATE person SET user_id = $2 WHERE id = $1`, [PERSON, subject('a viewer')]);
  await q(`UPDATE person SET user_id = $2 WHERE id = $1`, [PERSON_WHO_GAVE, subject('a member')]);

  const viewer = subject('a viewer');
  // The viewer's own, which end.
  await link('the viewer’s grant link that waits', 'person_link', HOME, PERSON, 'grant', viewer);
  await link('the viewer’s progress link', 'person_link', HOME, PERSON, 'view', viewer);
  await link('the viewer’s progress link of a migration', 'mapping_link', HOME, MIGRATION, 'view', viewer);
  // The viewer's, which were over already, or are a person's own by now.
  await link('the viewer’s link that ran out', 'person_link', HOME, PERSON, 'view', viewer, { expires: "now() - interval '1 day'" });
  await link('the viewer’s link revoked before', 'person_link', HOME, PERSON, 'view', viewer, { revoked: "now() - interval '1 day'" });
  await link('a grant link somebody gave access on', 'person_link', HOME, PERSON_WHO_GAVE, 'grant', viewer, { used: true });
  await link('the progress link of somebody who gave access', 'person_link', HOME, PERSON_WHO_GAVE, 'view', viewer);
  // A suspended viewer's, which ends too: one update from active, the row granted something.
  await link('a suspended viewer’s link', 'person_link', HOME, PERSON, 'view', subject('a viewer suspended'));
  // Everybody else's, which stand: a link of somebody whose row granted
  // nothing any more is not this migration's to end.
  await link('the owner’s link', 'person_link', HOME, PERSON, 'view', subject('the owner'));
  await link('a member’s link', 'person_link', HOME, PERSON, 'view', subject('a member'));
  await link('a viewer’s link who had declined', 'person_link', HOME, PERSON, 'view', subject('a viewer who declined'));
  await link('a link at the office by the viewer’s subject at home', 'person_link', OFFICE, PERSON_AT_THE_OFFICE, 'view', viewer);
  // And the same of a migration's links, which are a table of their own.
  await link('the viewer’s grant link of a migration that waits', 'mapping_link', HOME, MIGRATION, 'grant', viewer);
  await link('the viewer’s migration link that ran out', 'mapping_link', HOME, MIGRATION, 'view', viewer, { expires: "now() - interval '1 day'" });
  await link('the viewer’s migration link revoked before', 'mapping_link', HOME, MIGRATION, 'view', viewer, { revoked: "now() - interval '1 day'" });
  await link('a migration’s grant link somebody gave access on', 'mapping_link', HOME, MIGRATION_SOMEBODY_GAVE_ON, 'grant', viewer, { used: true });
  await link('the progress link of a migration somebody gave access on', 'mapping_link', HOME, MIGRATION_SOMEBODY_GAVE_ON, 'view', viewer);
  await link('the owner’s link of a migration', 'mapping_link', HOME, MIGRATION, 'view', subject('the owner'));
  await link('a migration link at the office by the viewer’s subject at home', 'mapping_link', OFFICE, MIGRATION_AT_THE_OFFICE, 'view', viewer);
  revokedBefore = await switchedOff();

  before0078 = (await q<{ at: string }>(`SELECT clock_timestamp()::text AS at`))[0]!.at;
  await runManagedMigrations({ driver, logger: () => {} });
}, 240_000);

afterAll(async () => {
  await driver?.end();
  if (staged) rmSync(staged, { recursive: true, force: true });
});

describe('a member becomes an admin', () => {
  it('whatever its state, and nobody else changes', async () => {
    const now = await members();
    const of = (name: Name) => now.find((m) => m.id === ids.get(name));
    for (const [name, , role, status] of BEFORE) {
      if (role === 'viewer') continue;
      expect(of(name), name).toMatchObject({ role: role === 'member' ? 'admin' : role, status });
    }
    expect(now.filter((m) => m.role === 'member' || m.role === 'viewer')).toEqual([]);
    // The row written without a role, too.
    expect((await q(`SELECT role FROM tenant_member WHERE user_id = 'subject by default'`))[0]).toEqual({ role: 'admin' });
  });

  it('says when on the row that changed, and writes no other row again', async () => {
    const written = await q<{ user_id: string }>(
      `SELECT user_id FROM tenant_member WHERE updated_at >= $1::timestamptz AND user_id LIKE 'subject %' ORDER BY user_id`,
      [before0078],
    );
    expect(written.map((r) => r.user_id)).toEqual(
      [...BEFORE.filter(([, , role]) => role === 'member').map(([name]) => subject(name)), 'subject by default'].sort(),
    );
  });

  it('is in the organisation’s own record for each one that grants something now or can, and for no other', async () => {
    const changed = await records('member.role_changed');
    expect(changed.map((r) => named(r.detail.memberId) ?? 'the row written without a role').sort()).toEqual(
      ['a member', 'a member invited', 'a member suspended', 'the office’s only member', 'the row written without a role'].sort(),
    );
    const one = changed.find((r) => r.detail.memberId === ids.get('a member invited'))!;
    expect(one).toEqual({
      tenant_id: HOME,
      actor: 'managed migration 0078',
      entity: 'member',
      detail: {
        memberId: ids.get('a member invited'),
        userId: subject('a member invited'),
        from: 'member',
        to: 'admin',
        status: 'invited',
        via: 'managed migration 0078',
      },
    });
    expect(changed.find((r) => r.detail.memberId === ids.get('the office’s only member'))!.tenant_id).toBe(OFFICE);
  });
});

describe('a viewer loses access', () => {
  it('whatever its state: no row of one is left', async () => {
    const left = (await members()).map((m) => named(m.id));
    for (const [name, , role] of BEFORE) {
      if (role === 'viewer') expect(left, name).not.toContain(name);
    }
    // And of everybody else, nobody went.
    expect(left.filter((n) => n !== undefined).sort()).toEqual(BEFORE.filter(([, , role]) => role !== 'viewer').map(([n]) => n).sort());
  });

  it('ends the links that person made, as a removed member’s end, and no other link', async () => {
    const ended = (await switchedOff()).filter((name) => !revokedBefore.includes(name));
    expect(ended).toEqual(
      [
        'a suspended viewer’s link',
        'the viewer’s grant link of a migration that waits',
        'the viewer’s grant link that waits',
        'the viewer’s progress link',
        'the viewer’s progress link of a migration',
      ].sort(),
    );
    expect(revokedBefore).toEqual(['the viewer’s link revoked before', 'the viewer’s migration link revoked before']);
  });

  it('leaves a link that was over already as it was: its end is not written again', async () => {
    // A link revoked before keeps the moment it was revoked, and one that ran
    // out is not revoked after the fact: neither is counted in the record.
    for (const name of ['the viewer’s link revoked before', 'the viewer’s migration link revoked before']) {
      const { table, id } = links.get(name)!;
      const [row] = await q<{ long_ago: boolean }>(`SELECT revoked_at < now() - interval '23 hours' AS long_ago FROM ${table} WHERE id = $1`, [id]);
      expect(row, name).toEqual({ long_ago: true });
    }
  });

  it('a person the viewer had said they were is nobody’s any more, and stays; a member’s stays theirs', async () => {
    expect(await q(`SELECT id, user_id FROM person WHERE id = ANY($1) ORDER BY id`, [[PERSON, PERSON_WHO_GAVE]])).toEqual([
      { id: PERSON, user_id: null },
      { id: PERSON_WHO_GAVE, user_id: subject('a member') },
    ]);
  });

  it('is in the organisation’s own record for each one that granted something, with how many links ended', async () => {
    const removed = await records('member.removed');
    expect(removed.map((r) => named(r.detail.memberId)).sort()).toEqual(
      ['a viewer', 'a viewer invited', 'a viewer suspended', 'the office’s viewer'].sort(),
    );
    expect(removed.find((r) => r.detail.memberId === ids.get('a viewer'))).toEqual({
      tenant_id: HOME,
      actor: 'managed migration 0078',
      entity: 'member',
      detail: {
        memberId: ids.get('a viewer'),
        userId: subject('a viewer'),
        role: 'viewer',
        status: 'active',
        via: 'managed migration 0078',
        linksEnded: 4,
      },
    });
    const suspended = removed.find((r) => r.detail.memberId === ids.get('a viewer suspended'))!;
    expect(suspended.detail).toEqual({
      memberId: ids.get('a viewer suspended'),
      userId: subject('a viewer suspended'),
      role: 'viewer',
      status: 'suspended',
      via: 'managed migration 0078',
      linksEnded: 1,
    });
    // No links, no number: the field is absent, as the Team page's record has it.
    expect(Object.keys(removed.find((r) => r.detail.memberId === ids.get('a viewer invited'))!.detail)).not.toContain('linksEnded');
    expect(removed.find((r) => r.detail.memberId === ids.get('the office’s viewer'))!.tenant_id).toBe(OFFICE);
  });
});

describe('a viewer’s sign-in account', () => {
  it('is found by the strays duty’s own statement, with when: it is kept the seven days a removed member’s is', async () => {
    // The statement as the script sends it. An account it does not find is
    // weighed as one nobody let in, by the day it was made (privacy, §9).
    const script = readFileSync(join(REPO, 'deploy', 'compose', 'idp-strays.sh'), 'utf8');
    const statement = /^db "\$\{WORK\}\/removed" "([^"]+)"$/m.exec(script)?.[1];
    expect(statement, 'idp-strays.sh reads no record of removals').toBeDefined();
    const found = (await q<Record<string, unknown>>(statement!)).map((r) => Object.values(r));
    expect(found.map(([who]) => who).sort()).toEqual(
      ['a viewer', 'a viewer invited', 'a viewer suspended', 'the office’s viewer'].map((n) => subject(n as Name)).sort(),
    );
    for (const [who, at] of found) {
      expect(Number.isInteger(Number(at)), `${String(who)}: not whole seconds`).toBe(true);
      expect(Math.abs(Number(at) - Date.now() / 1000), String(who)).toBeLessThan(600);
    }
  });
});

describe('the column from then on', () => {
  const insert = (role: string | null) =>
    q(
      role === null
        ? `INSERT INTO tenant_member (tenant_id, user_id, email) VALUES ($1, 'after', 'after@example.test')`
        : `INSERT INTO tenant_member (tenant_id, user_id, email, role) VALUES ($1, 'after-${role}', 'after-${role}@example.test', '${role}')`,
      [OFFICE],
    ).then(
      () => 'written',
      (e: { code?: string }) => e.code,
    );

  it('takes an owner and an admin, and no other role', async () => {
    expect(await insert('owner')).toBe('written');
    expect(await insert('admin')).toBe('written');
    expect(await insert('member')).toBe('23514');
    expect(await insert('viewer')).toBe('23514');
  });

  it('refuses a row written without a role, rather than give it one', async () => {
    // NOT NULL, with no default any more.
    expect(await insert(null)).toBe('23502');
  });

  it('is what the code’s own schema says: two roles, a role on every row, and no default', () => {
    // A default here would let a writer leave the role out and be given one,
    // which the column refuses; a third name here would compile and be refused.
    const role = getTableConfig(tenantMember).columns.find((c) => c.name === 'role')!;
    expect({ roles: role.enumValues, onEveryRow: role.notNull, byDefault: role.hasDefault }).toEqual({
      roles: ['owner', 'admin'],
      onEveryRow: true,
      byDefault: false,
    });
  });

  it('applied a second time, changes nothing', async () => {
    const before = { members: await members(), changed: (await records('member.role_changed')).length, removed: (await records('member.removed')).length };
    // Forgotten by the chain's own books, so that it really runs again.
    const forgotten = await q(`DELETE FROM ${MANAGED_BOOKKEEPING_TABLE} WHERE version LIKE '0078%' RETURNING version`);
    expect(forgotten).toHaveLength(1);
    const again = await runManagedMigrations({ driver, logger: () => {} });
    expect(again.applied).toHaveLength(1);
    expect({ members: await members(), changed: (await records('member.role_changed')).length, removed: (await records('member.removed')).length }).toEqual(before);
  });
});
