// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT THE LIST OF STEPS BEFORE A SWITCH IS TOLD (workplan 0189 T1, finding
 * F22; the owner, 2026-12-29).
 *
 * *Confirmed* said *Done* once the check passed, though nothing was read back:
 * the progress read did not say whether a read-back ran. And before the switch
 * *Sharing* asks for its list, which is read from the old account, so the page
 * has to know a list with nothing open from a list that nobody read yet: both
 * had no open row.
 *
 * Both are read from what the ledger keeps already. This asks the served API,
 * as `app_user` on a real PostgreSQL, over the run rows a read-back leaves
 * (`RunStore`, with what `runConfirmationPass` closes them with) and the rows
 * of the sharing checklist, and settles one at the checklist's own door.
 *
 * Handed its database (`an-integration-test-is-handed-its-database`): it reads
 * `TEST_DATABASE_URL` and derives `app_user`'s URL from it.
 *
 * UUID family: 0189f220-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { refreshShareGrants } from '@openmig/core';
import { PgLedger, RunStore, withTenant } from '@openmig/ledger';
import { asMappingId, asTenantId, calendarSharingLine, mailboxAccessLine } from '@openmig/shared';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const JWT_SECRET = 'test-secret-for-integration-tests';
vi.stubEnv('JWT_SECRET', JWT_SECRET);
vi.stubEnv('APP_DATABASE_URL', Object.assign(new URL(PG), { username: 'app_user', password: 'app_password' }).toString());

const { default: app } = await import('../../index.ts');
const { seedMembership } = await import('../../__tests__/seed-membership.ts');

const P = '0189f220-e29b-41d4-a716-4466554400';
const TENANT = asTenantId(`${P}01`);
const MAIL = asMappingId(`${P}31`);
const FILES = asMappingId(`${P}32`);
const OWNER = 'owner-0189f220';

const request = supertest(app);
const owner = {
  Authorization: `Bearer ${jwt.sign({ sub: OWNER, tenantId: TENANT, role: 'owner', email: 'owner@example.test' }, JWT_SECRET)}`,
};

let pool: Pool;

/** One part of a read-back of the mail, closed as the pass closes it. */
const readBack = (
  status: 'succeeded' | 'failed' | 'cancelled' | 'running',
  over: { readonly continues?: true; readonly budgetPause?: object } = {},
) =>
  withTenant(pool, TENANT, async (db) => {
    const runs = new RunStore(db);
    const part = { id: 'one', since: '2026-12-29T08:00:00.000Z', before: 0 };
    const id = await runs.startRun({ tenantId: TENANT, mappingId: MAIL, kind: 'confirm', trigger: 'manual', stats: { readBack: part } });
    if (status === 'running') return;
    const { continues, budgetPause } = over;
    await runs.finishRun(id, status, {
      itemsProcessed: 2,
      errors: 0,
      readBack: { ...part, ...(continues ? { continues } : {}) },
      ...(budgetPause ? { budgetPause } : {}),
    });
  });

/** Of each migration, whether the progress read says that it was read back: the field as it came. */
const saidReadBack = async (): Promise<Record<string, unknown>> => {
  const answered = await request.get('/api/migrations/progress').set(owner);
  expect(answered.status, answered.text).toBe(200);
  return Object.fromEntries(
    (answered.body.mappings as Array<{ mappingId: string; readBack?: unknown }>).map((m) => [m.mappingId, m.readBack]),
  );
};

/** What *Needs you* counts of one migration's sharing, a quiet one too. */
const sharingOf = async (mappingId: string): Promise<{ open: unknown; notRead: unknown }> => {
  const answered = await request.get('/api/attention?all=true').set(owner);
  expect(answered.status, answered.text).toBe(200);
  const row = (answered.body.mappings as Array<Record<string, unknown>>).find((m) => m.mappingId === mappingId)!;
  return { open: row.sharingOpen, notRead: row.sharingNotRead };
};

beforeAll(async () => {
  pool = new Pool({ connectionString: PG });
  await pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
  await pool.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'What the step list is told', 'active')`, [TENANT]);
  await seedMembership(pool, TENANT, OWNER);
  for (const [connection, box, role, kind] of [
    [`${P}11`, `${P}21`, 'source', 'google_drive'],
    [`${P}12`, `${P}22`, 'target', 'nextcloud'],
    [`${P}13`, `${P}23`, 'target', 'nextcloud'],
  ]) {
    await pool.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1, $2, $3, $4, $4, '{}', 'connected')`,
      [connection, TENANT, role, kind],
    );
    await pool.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [box, TENANT, connection]);
  }
  for (const [id, target, name] of [
    [MAIL, `${P}22`, 'Mail'],
    [FILES, `${P}23`, 'Files'],
  ]) {
    await pool.query(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, name, status) VALUES ($1, $2, $3, $4, $5, 'active')`,
      [id, TENANT, `${P}21`, target, name],
    );
  }
}, 120_000);

beforeEach(async () => {
  await pool.query('DELETE FROM run WHERE tenant_id = $1', [TENANT]);
});

afterAll(async () => {
  await pool.query('DELETE FROM share_grant WHERE tenant_id = $1', [TENANT]);
  await pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
  await pool.end();
  vi.unstubAllEnvs();
}, 60_000);

describe('whether a read-back has finished, on the progress read', () => {
  it('says nothing before one ran, also when copying passes did', async () => {
    await pool.query(
      `INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, stats) VALUES ($1, $2, 'incremental', 'schedule', 'succeeded', '{}')`,
      [TENANT, MAIL],
    );
    expect(await saidReadBack()).toEqual({ [MAIL]: undefined, [FILES]: undefined });
  });

  it.each([
    ['is still running', () => readBack('running')],
    ['failed', () => readBack('failed')],
    ['was stopped with its access', () => readBack('cancelled')],
    ['stopped at its time and asked for a next part', () => readBack('succeeded', { continues: true })],
    ['stopped on a spent budget', () => readBack('succeeded', { budgetPause: { provider: 'google', ceilingBytes: 1, spentBytes: 1, windowResetsAt: null } })],
  ])('says nothing of one that %s', async (_what, leave) => {
    await leave();
    expect(await saidReadBack()).toEqual({ [MAIL]: undefined, [FILES]: undefined });
  });

  it('says it of the migration that was read back, and of no other', async () => {
    await readBack('succeeded', { continues: true });
    await readBack('succeeded');
    expect(await saidReadBack()).toEqual({ [MAIL]: true, [FILES]: undefined });
  });

  it('goes on saying it when a later one was cut off: the list is still there to read', async () => {
    await readBack('succeeded');
    await readBack('failed');
    expect(await saidReadBack()).toMatchObject({ [MAIL]: true });
  });
});

describe('the sharing checklist, on the read of what waits', () => {
  it('tells a list nobody read from one that was read and has nothing on it (workplan 0052 T8)', async () => {
    const readIt = (needs?: 'permission') =>
      withTenant(pool, TENANT, (db) =>
        refreshShareGrants({
          tenantId: TENANT,
          mappingId: MAIL,
          ledger: new PgLedger(db),
          readBy: OWNER,
          delegationReason: 'not read',
          delegationLine: mailboxAccessLine('gmail'),
          scans: [async () => ({ kind: 'not_discoverable' as const, reason: 'a paragraph', line: calendarSharingLine('googleCalendar'), ...(needs ? { needs } : {}) })],
        }),
      );
    const page = async () => (await request.get(`/api/migrations/${MAIL}/sharing`).set(owner)).body as { lastRead?: { notRead: Array<{ about: string }> } };
    try {
      // Another reading would bring more: still one to ask for.
      await readIt('permission');
      expect([await sharingOf(MAIL), (await page()).lastRead]).toEqual([{ open: 0, notRead: true }, undefined]);
      await readIt();
      expect(await sharingOf(MAIL)).toEqual({ open: 0, notRead: undefined });
      expect((await page()).lastRead!.notRead.map(({ about }) => about)).toEqual(['mailbox', 'calendar']);
      // The other migration's list is its own.
      expect(await sharingOf(FILES)).toEqual({ open: 0, notRead: true });
    } finally {
      await pool.query(`DELETE FROM audit_log WHERE tenant_id = $1 AND action = 'share.read'`, [TENANT]);
    }
  });

  it('tells a list nobody read from one whose every share is settled', async () => {
    expect(await sharingOf(FILES)).toEqual({ open: 0, notRead: true });

    await withTenant(pool, TENANT, (db) =>
      new PgLedger(db).upsertShareGrants(TENANT, FILES, [
        {
          grantHash: '0189f220'.repeat(8),
          subject: 'drive_item',
          onLabel: 'Begroting.ods',
          grantee: 'collega@example.org',
          role: 'reader',
          viaLink: false,
          raw: 'reader',
          verdict: 'clean',
          verdictTarget: 'Can view',
        },
      ]),
    );
    expect(await sharingOf(FILES)).toEqual({ open: 1, notRead: undefined });
    // The other migration's list is its own.
    expect(await sharingOf(MAIL)).toEqual({ open: 0, notRead: true });

    // Settled, here by a tick: what is left is a list with nothing open, and not an empty one.
    const { body } = await request.get(`/api/migrations/${FILES}/sharing`).set(owner);
    const settled = await request
      .post(`/api/migrations/${FILES}/sharing/${body.grants[0].id}/decision`)
      .set(owner)
      .send({ action: 'done' });
    expect(settled.status, settled.text).toBe(200);
    expect(await sharingOf(FILES)).toEqual({ open: 0, notRead: undefined });
  });
});
