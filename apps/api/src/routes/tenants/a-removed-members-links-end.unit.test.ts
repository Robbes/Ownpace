// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE LINKS A REMOVED MEMBER MADE END WITH THEIR MEMBERSHIP (the owner,
 * 2026-12-24; `packages/managed/src/links-a-removed-member-made.ts`).
 *
 * A link asks nobody who made it. So a link made by somebody who was then
 * removed from the organisation kept working until its date, a progress link
 * for up to 180 days. The owner: *"end those links when the member is
 * removed."*
 *
 * What this holds, through the Team page's own route, against a real database
 * (PGlite, both migration chains, as `app_user`, so row security is in force):
 *
 *  - every link they made that could still be used is switched off in the
 *    removal's transaction: a person's and a migration's, to give access and
 *    to follow progress;
 *  - a link that could not be used anyway keeps its state: used, run out, or
 *    revoked before, with the time it was revoked then;
 *  - the progress page of somebody who gave access stays: the one a grant
 *    handed over, which no member made, and one a member made by hand for a
 *    person or a migration that a grant link was used for. **Stop copying**
 *    stands there;
 *  - other members' links stay, and this member's in another organisation;
 *  - the removal's record says how many ended, and nothing where there were
 *    none; a removal that is refused, or whose record cannot be written, ends
 *    none;
 *  - the same statements, sent as `operator.sh leave` sends them, over the
 *    owner's connection, which no row security holds back: the organisation is
 *    in the statement, and they end the same links and no other's.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { LINKS_MADE_BY_END, LINK_TABLES, runManagedMigrations } from '@openmig/managed';

// UUID family 5f630000-…, unused elsewhere in the repo.
const TENANT = '5f630000-e29b-41d4-a716-446655441801';
const OTHER_TENANT = '5f630000-e29b-41d4-a716-446655441802';
const ANNA = '5f630000-e29b-41d4-a716-446655441811';
const BEN = '5f630000-e29b-41d4-a716-446655441812';
const ELSEWHERE = '5f630000-e29b-41d4-a716-446655441813';
const WATCHED = '5f630000-e29b-41d4-a716-446655441821';
const GRANTED = '5f630000-e29b-41d4-a716-446655441822';
const OWNER = { tenantId: TENANT, userId: 'sub-owner-links', userRole: 'owner' };
const FORMER = 'sub-former-links';

let driver: LedgerDriver;
let caller: { tenantId?: string; userId?: string; userRole?: string } = {};

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (!caller.tenantId) return void res.status(401).json({ error: 'Unauthorized' });
      Object.assign(req, caller);
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: memberRoutes } = await import('./members.ts');

const app = express();
app.use(express.json());
app.use('/api/tenants/:tenantId/members', memberRoutes);

/** A statement on the database's own superuser: row security does not hold it back. */
async function rows(sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sql, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

async function seeded(userId: string, email: string, role: string, tenant = TENANT): Promise<string> {
  const [row] = await rows(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status, joined_at)
     VALUES ($1, $2, $3, $4, 'active', now()) RETURNING id`,
    [tenant, userId, email, role],
  );
  return row!.id as string;
}

const IN_A_WEEK = `now() + interval '7 days'`;
const YESTERDAY = `now() - interval '1 day'`;

/** A link, by the name a case knows it under. `its` is the person or the migration it is for. */
const links = new Map<string, { table: 'person_link' | 'mapping_link'; id: string }>();
async function link(
  name: string,
  table: 'person_link' | 'mapping_link',
  its: string,
  purpose: 'grant' | 'view',
  by: string,
  state: { expires?: string; used?: boolean; revoked?: string; tenant?: string } = {},
): Promise<void> {
  const column = table === 'person_link' ? 'person_id' : 'mapping_id';
  const [row] = await rows(
    `INSERT INTO ${table} (tenant_id, ${column}, purpose, secret_hash, created_by, expires_at, used_at, revoked_at)
     VALUES ($1, $2, $3, 'not-a-real-hash', $4, ${state.expires ?? IN_A_WEEK}, ${state.used ? 'now()' : 'NULL'}, ${state.revoked ?? 'NULL'})
     RETURNING id`,
    [state.tenant ?? TENANT, its, purpose, by],
  );
  links.set(name, { table, id: row!.id as string });
}

/** Which of the named links are switched off now, sorted. */
async function switchedOff(): Promise<string[]> {
  const off: string[] = [];
  for (const [name, { table, id }] of links) {
    const [row] = await rows(`SELECT revoked_at IS NOT NULL AS off FROM ${table} WHERE id = $1`, [id]);
    if (row!.off) off.push(name);
  }
  return off.sort();
}

const removals = () =>
  rows(`SELECT detail FROM audit_log WHERE tenant_id = $1 AND action = 'member.removed' ORDER BY at`, [TENANT]);

/** A migration, with the account and the mailbox it needs under it. */
async function migration(id: string, tenant = TENANT): Promise<void> {
  const [account] = await rows(
    `INSERT INTO connection (tenant_id, role, kind, display_name) VALUES ($1, 'source', 'imap', 'Old mail') RETURNING id`,
    [tenant],
  );
  const [mailbox] = await rows(`INSERT INTO mailbox (tenant_id, connection_id) VALUES ($1, $2) RETURNING id`, [tenant, account!.id]);
  await rows(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id) VALUES ($1, $2, $3)`, [id, tenant, mailbox!.id]);
}

let formerId = '';

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await rows('INSERT INTO tenant (id, name) VALUES ($1, $2), ($3, $4)', [TENANT, 'Acme Families', OTHER_TENANT, 'Elsewhere']);
  // 120s for the reason every PGlite fixture here carries it: both migration
  // chains run before the first test, and a loaded runner is slow.
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  caller = OWNER;
  links.clear();
  for (const table of ['person_link', 'mapping_link', 'mailbox_mapping', 'mailbox', 'connection', 'person', 'audit_log', 'tenant_member']) {
    await rows(`DELETE FROM ${table} WHERE tenant_id = ANY($1::uuid[])`, [[TENANT, OTHER_TENANT]]);
  }
  await seeded(OWNER.userId, 'owner@acme.test', 'owner');
  formerId = await seeded(FORMER, 'former@acme.test', 'admin');
  await seeded(FORMER, 'former@acme.test', 'admin', OTHER_TENANT);
  await rows(
    `INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $4, 'Anna'), ($2, $4, 'Ben'), ($3, $5, 'Cor')`,
    [ANNA, BEN, ELSEWHERE, TENANT, OTHER_TENANT],
  );
  await migration(WATCHED);
  await migration(GRANTED);
});

/** Everything a member can have made, and what stands beside it. */
async function everyKind(): Promise<void> {
  // Ben only follows: nobody gave access through a link of his.
  await link('a grant link that waits', 'person_link', BEN, 'grant', FORMER);
  await link('a progress link for somebody who follows', 'person_link', BEN, 'view', FORMER);
  await link('a grant link that ran out', 'person_link', BEN, 'grant', FORMER, { expires: YESTERDAY });
  await link('a link revoked before', 'person_link', BEN, 'view', FORMER, { revoked: YESTERDAY });
  await link('the owner’s link', 'person_link', BEN, 'view', OWNER.userId);
  // Anna gave access through a link the removed member sent her.
  await link('a grant link that was used', 'person_link', ANNA, 'grant', FORMER, { used: true });
  await link('the progress page the grant handed over', 'person_link', ANNA, 'view', 'granted-by-link');
  await link('a progress link made by hand for somebody who gave access', 'person_link', ANNA, 'view', FORMER);
  // The links of before, on a migration.
  await link('a migration’s grant link that waits', 'mapping_link', WATCHED, 'grant', FORMER);
  await link('a migration’s progress link', 'mapping_link', WATCHED, 'view', FORMER);
  await link('a used grant link of a migration', 'mapping_link', GRANTED, 'grant', FORMER, { used: true });
  await link('the progress link of a migration that was granted', 'mapping_link', GRANTED, 'view', FORMER);
  // The same subject, in another organisation.
  await link('their link in another organisation', 'person_link', ELSEWHERE, 'grant', FORMER, { tenant: OTHER_TENANT });
}

const ENDS = [
  'a grant link that waits',
  'a migration’s grant link that waits',
  'a migration’s progress link',
  'a progress link for somebody who follows',
];

describe('the links a removed member made', () => {
  it('end with the removal, each one that could still be used, and no other', async () => {
    await everyKind();
    expect(await switchedOff()).toEqual(['a link revoked before']);

    await request(app).delete(`/api/tenants/${TENANT}/members/${formerId}`).expect(204);

    // What ended. Everything else is as it was: used, run out, the owner's,
    // another organisation's, and the progress pages of whoever gave access.
    expect(await switchedOff()).toEqual([...ENDS, 'a link revoked before'].sort());
  });

  it('are counted on the removal’s record', async () => {
    await everyKind();
    await request(app).delete(`/api/tenants/${TENANT}/members/${formerId}`).expect(204);
    expect(await removals()).toEqual([{ detail: expect.objectContaining({ userId: FORMER, linksEnded: ENDS.length }) }]);
  });

  it('leave a link revoked before with the time it was revoked then', async () => {
    await everyKind();
    const before = await rows(`SELECT revoked_at FROM person_link WHERE id = $1`, [links.get('a link revoked before')!.id]);
    await request(app).delete(`/api/tenants/${TENANT}/members/${formerId}`).expect(204);
    expect(await rows(`SELECT revoked_at FROM person_link WHERE id = $1`, [links.get('a link revoked before')!.id])).toEqual(before);
  });

  it('are not named on the record of somebody who made none', async () => {
    await link('the owner’s link', 'person_link', BEN, 'view', OWNER.userId);
    await request(app).delete(`/api/tenants/${TENANT}/members/${formerId}`).expect(204);
    const [record] = await removals();
    expect(record!.detail).not.toHaveProperty('linksEnded');
    expect(await switchedOff()).toEqual([]);
  });

  it('end by the same statements over the owner’s connection, where no row security narrows them', async () => {
    await everyKind();
    let ended = 0;
    for (const { table } of LINK_TABLES) {
      ended += (await rows(LINKS_MADE_BY_END[table], [TENANT, FORMER, new Date()])).length;
    }
    expect(ended).toBe(ENDS.length);
    // And not their link in the other organisation, which this connection can see.
    expect(await switchedOff()).toEqual([...ENDS, 'a link revoked before'].sort());
  });

  it('stay when the removal is refused', async () => {
    await everyKind();
    // Nobody removes themselves.
    caller = { tenantId: TENANT, userId: FORMER, userRole: 'admin' };
    const res = await request(app).delete(`/api/tenants/${TENANT}/members/${formerId}`);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await switchedOff()).toEqual(['a link revoked before']);
  });

  it('stay when the record cannot be written: the removal, its record and the links are one transaction', async () => {
    await everyKind();
    await rows(`CREATE FUNCTION refuse_the_record() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'the record is refused'; END $$`);
    await rows(`CREATE TRIGGER refuse_the_record BEFORE INSERT ON audit_log
      FOR EACH ROW WHEN (NEW.action = 'member.removed') EXECUTE FUNCTION refuse_the_record()`);
    try {
      const res = await request(app).delete(`/api/tenants/${TENANT}/members/${formerId}`);
      expect(res.status).toBe(500);
      expect(await switchedOff()).toEqual(['a link revoked before']);
    } finally {
      await rows('DROP TRIGGER refuse_the_record ON audit_log');
      await rows('DROP FUNCTION refuse_the_record()');
    }
  });
});
