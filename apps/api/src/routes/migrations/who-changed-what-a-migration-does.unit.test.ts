// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO CHANGED WHAT A MIGRATION DOES (workplan 0137 T4; found with 0171 T6).
 *
 * A migration's state is recorded with who moved it (`mapping.status`), and so
 * is a data type somebody adds (`path.added`). The rest of what a member can
 * change on a migration went through one door that recorded nothing: from one
 * pass to the next a calendar was copied, the older items came in, the copies
 * landed in another folder, and the organisation could not say who had asked.
 *
 * One `mapping.revised` row for one press, in the transaction that writes the
 * change: who, which migration, and which settings now hold something else.
 * Never what they hold, because a name, a folder and a calendar's path can say
 * who somebody is. A press that changes nothing leaves nothing: a log full of
 * what did not happen is one that nobody reads.
 *
 * The real route over a real in-process ledger, both chains.
 */

process.env.SECRET_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';

// UUID family 01370004-…-4400xx, unused elsewhere in the repo.
const P = '01370004-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
/** A calendar account, and somebody's Drive: each has settings the other has not. */
const ANNA = `${P}11`;
const DRIVE = `${P}12`;

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'pat', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: migrationRoutes } = await import('./index.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<Record<string, unknown>>(text, params)).rows;
  } finally {
    await conn.release();
  }
}

const CHOIR = '/remote.php/dav/calendars/anna/choir_shared_by_bo/';
const CLINIC = '/remote.php/dav/calendars/anna/clinic_shared_by_cor/';

/** What each migration holds before every case: values that a change below can also restate. */
const HELD = {
  [ANNA]: { recentOnly: { days: 90, anchor: '2026-12-01T10:00:00.000Z' }, calendars: { copyNotOwned: [CHOIR] } },
  [DRIVE]: { rootFolderId: 'folder-of-bo', nativeFilePolicies: { document: 'export-office' } },
} as const;

const put = (mapping: string, body: Record<string, unknown>) => request(app).put(`/api/migrations/${mapping}`).send(body);
const recorded = () => sql(`SELECT actor, action, entity, detail FROM audit_log WHERE tenant_id = $1 ORDER BY at, action`, [TENANT]);

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'who changed it']);
  for (const [mapping, kind, domain, n] of [
    [ANNA, 'caldav', 'calendar', '2'],
    [DRIVE, 'google_drive', 'file', '3'],
  ] as const) {
    await sql(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source',$3,'the old account','{}'::jsonb,'connected')`,
      [`${P}${n}1`, TENANT, kind],
    );
    await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','anna@example.invalid')`, [
      `${P}${n}2`,
      TENANT,
      `${P}${n}1`,
    ]);
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, name) VALUES ($1,$2,$3,'Anna')`, [mapping, TENANT, `${P}${n}2`]);
    await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)`, [TENANT, mapping, domain]);
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  for (const mapping of [ANNA, DRIVE] as const) {
    await sql(
      `UPDATE mailbox_mapping SET status = 'paused', name = 'Anna', schedule = '0 3 * * *', target_folder_prefix = 'Old account',
              source_config_override = $2::jsonb WHERE id = $1`,
      [mapping, JSON.stringify(HELD[mapping])],
    );
  }
  await sql(`DELETE FROM audit_log WHERE tenant_id = $1`, [TENANT]);
});

describe('a change of a migration', () => {
  it.each<[string, string, Record<string, unknown>, Record<string, unknown>]>([
    ['a calendar somebody else shares, chosen as well', ANNA, { calendars: { copyNotOwned: [CHOIR, CLINIC] } }, { changed: ['calendars'], sharedCalendars: 2 }],
    ['all of them', ANNA, { calendars: { copyNotOwned: 'all' } }, { changed: ['calendars'], sharedCalendars: 'all' }],
    ['none of them any more', ANNA, { calendars: { copyNotOwned: [] } }, { changed: ['calendars'], sharedCalendars: 0 }],
    ['the older items beside the last 90 days', ANNA, { recentOnly: false }, { changed: ['recentOnly'] }],
    ['its name', ANNA, { name: 'Anna van Dijk' }, { changed: ['name'] }],
    ['how often it copies', ANNA, { syncConfig: { schedule: '30 4 * * *' } }, { changed: ['schedule'] }],
    ['back to the automatic pace', ANNA, { syncConfig: { schedule: null } }, { changed: ['schedule'] }],
    ['the folder the copies land in', ANNA, { targetFolderPrefix: 'From Anna' }, { changed: ['targetFolderPrefix'] }],
    ['the folder it copies from', DRIVE, { sourceConfig: { rootFolderId: 'folder-of-cor' } }, { changed: ['rootFolderId'] }],
    ['the format of Google’s own files', DRIVE, { sourceConfig: { nativeFilePolicies: { document: 'refuse' } } }, { changed: ['nativeFilePolicies'] }],
    [
      'three at once, in one press',
      ANNA,
      { name: 'Anna van Dijk', recentOnly: false, calendars: { copyNotOwned: 'all' } },
      { changed: ['calendars', 'name', 'recentOnly'], sharedCalendars: 'all' },
    ],
  ])('leaves who made it: %s', async (_what, mapping, body, said) => {
    const res = await put(mapping, body);
    expect(res.status, res.text).toBe(200);
    expect(await recorded()).toEqual([
      { actor: 'pat', action: 'mapping.revised', entity: 'mapping', detail: { mappingId: mapping, ...said } },
    ]);
  });

  it('and never what the setting holds: a name, a folder and a path can say who somebody is', async () => {
    await put(ANNA, { name: 'Anna van Dijk', targetFolderPrefix: 'From Anna', calendars: { copyNotOwned: [CLINIC] } });
    await put(DRIVE, { sourceConfig: { rootFolderId: 'folder-of-cor' } });
    const rows = await recorded();
    expect(rows).toHaveLength(2);
    expect(JSON.stringify(rows)).not.toMatch(/anna|dijk|choir|clinic|\bbo\b|cor\b|folder-of/i);
  });

  it.each<[string, string, Record<string, unknown>]>([
    ['the calendars that are chosen already', ANNA, { calendars: { copyNotOwned: [CHOIR] } }],
    ['the last 90 days, which it copies', ANNA, { recentOnly: true }],
    ['the name it has', ANNA, { name: ' Anna ' }],
    ['the schedule it has', ANNA, { syncConfig: { schedule: '0 3 * * *' } }],
    ['the folder the copies land in already', ANNA, { targetFolderPrefix: 'Old account' }],
    ['the format it has', DRIVE, { sourceConfig: { nativeFilePolicies: { document: 'export-office' } } }],
    ['nothing', ANNA, {}],
  ])('leaves nothing when it asks for %s', async (_what, mapping, body) => {
    const res = await put(mapping, body);
    expect(res.status, res.text).toBe(200);
    expect(await recorded()).toEqual([]);
  });

  it('leaves nothing where it was refused', async () => {
    await sql(`UPDATE mailbox_mapping SET status = 'done' WHERE id = $1`, [ANNA]);
    expect((await put(ANNA, { calendars: { copyNotOwned: 'all' } })).status).toBe(409);
    expect(await recorded()).toEqual([]);
  });

  it('of its state is recorded as it was, and once', async () => {
    const running = () => sql(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [ANNA]);
    await running();
    expect((await put(ANNA, { status: 'paused' })).status).toBe(200);
    expect((await recorded()).map((r) => r.action)).toEqual(['mapping.status']);

    await sql(`DELETE FROM audit_log WHERE tenant_id = $1`, [TENANT]);
    await running();
    expect((await put(ANNA, { status: 'paused', name: 'Anna van Dijk' })).status).toBe(200);
    const both = await recorded();
    expect(both.map((r) => r.action).sort()).toEqual(['mapping.revised', 'mapping.status']);
    expect(both.find((r) => r.action === 'mapping.revised')).toMatchObject({ detail: { changed: ['name'] } });
  });

  it('is not made where who made it cannot be written', async () => {
    await sql(`CREATE FUNCTION no_record_0137() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'the audit log is full'; END $$`);
    await sql(`CREATE TRIGGER no_record_0137 BEFORE INSERT ON audit_log FOR EACH ROW EXECUTE FUNCTION no_record_0137()`);
    try {
      expect((await put(ANNA, { calendars: { copyNotOwned: 'all' } })).status).toBe(500);
    } finally {
      await sql('DROP TRIGGER no_record_0137 ON audit_log');
      await sql('DROP FUNCTION no_record_0137()');
    }
    const [row] = await sql(`SELECT source_config_override AS override FROM mailbox_mapping WHERE id = $1`, [ANNA]);
    expect(row).toEqual({ override: HELD[ANNA] });
  });
});
