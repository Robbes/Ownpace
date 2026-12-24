// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CALENDAR SOMEBODY ELSE SHARES, AT THE DOORS (workplan 0171 T6, D1 (a)).
 *
 * The setting is in no request that the pages send at *Start*, so where it
 * comes from is this router: it writes it into every migration it makes that
 * can copy a calendar, and into no other. A migration from before has none and
 * copies such a calendar as it did, which is why the default is written down
 * when a migration is made and never read into one that says nothing.
 *
 * Then the tick on the page. It is one key of a row's settings, laid over the
 * others; the count that the page shows follows it without counting the
 * account again; and the row keeps its `updatedAt`, because *Review and start*
 * takes a later one to mean that the count is of another migration.
 *
 * And ADR-0035 decision 5: for an account that a person connected themselves
 * the organisation's page is told how many there are, and not which.
 *
 * The real routes over a real in-process ledger, both chains.
 */

process.env.SECRET_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { A_FINISHED_MIGRATION_COPIES_NOTHING_MORE } from '@openmig/shared';

// UUID family 01710006-…-4400xx, unused elsewhere in the repo.
const P = '01710006-e29b-41d4-a716-4466554400';
const TENANT = `${P}21`;
const CONN = `${P}22`;
const BOX = `${P}23`;
const MAPPING = `${P}24`;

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

const { default: migrationRoutes, CreateMappingSchema, createdOverride } = await import('./index.ts');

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

/** The default D1 decided: none of them, until somebody chooses one. */
const NONE = { calendars: { copyNotOwned: [] } };

/** A body as *Start a migration* posts one: it says nothing of calendars. */
function body(sourceType: string, domains: string[], more: Record<string, unknown> = {}) {
  return {
    name: 'Anna',
    sourceType,
    sourceConfig: { username: 'anna@example.invalid', password: 'p', host: 'old.example.invalid', port: 443 },
    targetType: domains.includes('email') ? 'jmap' : 'nextcloud',
    targetConfig: { url: 'https://new.example.invalid/remote.php/dav', host: 'new.example.invalid', port: 443, username: 'anna', password: 'p' },
    syncConfig: { domains },
    ...more,
  };
}

describe('a migration as it is made', () => {
  const NOW = new Date('2026-12-24T10:00:00.000Z');
  const stored = (made: unknown) => createdOverride(CreateMappingSchema.parse(made), NOW);

  it('has the default in its own row, from the press on Start', async () => {
    const res = await request(app).post('/api/migrations').send(body('caldav', ['calendar']));
    expect(res.status, res.text).toBe(201);
    const [row] = await sql(`SELECT source_config_override AS override FROM mailbox_mapping WHERE id = $1`, [res.body.id]);
    expect(row).toEqual({ override: NONE });
  });

  it.each([
    ['a calendar account copied for its task lists: the calendars can be added later', 'caldav', ['task']],
    ['a source that declares nothing, whose calendars were ticked', 'imap', ['calendar']],
  ])('and so has %s', (_what, sourceType, domains) => {
    expect(stored(body(sourceType, domains))).toEqual(NONE);
  });

  it.each([
    ['a source of contacts', 'carddav', ['contact']],
    ['a source of files', 'webdav', ['file']],
    ['a plain mail server, which nothing can be added to later', 'imap', ['email']],
  ])('says nothing of calendars for %s, as before', (_what, sourceType, domains) => {
    expect(stored(body(sourceType, domains))).toBeNull();
  });

  it('beside the 90 days, and beside a reused connection’s own answers', () => {
    const recentOnly = { days: 90, anchor: NOW.toISOString() };
    expect(stored(body('caldav', ['calendar'], { recentOnly: true }))).toEqual({ ...NONE, recentOnly });
    const reused = { ...body('graph', ['calendar'], { recentOnly: true }), sourceConnectionId: CONN };
    expect(stored(reused)).toEqual({ ...NONE, recentOnly, mailbox: 'anna@example.invalid' });
  });

  it('or has what the request asked for, as a mapping file can', () => {
    for (const copyNotOwned of ['all', ['/calendars/anna/choir_shared_by_bo/']]) {
      expect(stored(body('caldav', ['calendar'], { calendars: { copyNotOwned } }))).toEqual({ calendars: { copyNotOwned } });
    }
  });
});

const CHOIR = '/remote.php/dav/calendars/anna/choir_shared_by_bo/';
const CLINIC = '/remote.php/dav/calendars/anna/clinic_shared_by_cor/';
/** What else the row holds, which a choice must leave alone. */
const OTHERS = { user: 'anna@example.invalid', recentOnly: { days: 90, anchor: '2026-12-01T10:00:00.000Z' } };

const migration = async () =>
  (await sql(`SELECT source_config_override AS override, updated_at, name FROM mailbox_mapping WHERE id = $1`, [MAPPING]))[0]!;
const put = (sent: Record<string, unknown>) => request(app).put(`/api/migrations/${MAPPING}`).send(sent);
const choose = (copyNotOwned: unknown) => put({ calendars: { copyNotOwned } });

interface CountedRow {
  readonly name: string;
  readonly items: number;
  readonly notOwned?: Record<string, unknown>;
}
/** The calendars' line of *Review and start*: the total, and each row that is somebody else's. */
async function count(): Promise<{ total: number; theirs: CountedRow[]; said: string }> {
  const res = await request(app).get(`/api/migrations/${MAPPING}/discovery`);
  expect(res.status, res.text).toBe(200);
  const calendars = (res.body.domains as Array<{ domain: string; items: number; perCollection?: CountedRow[] }>).find(
    (d) => d.domain === 'calendar',
  )!;
  return { total: calendars.items, theirs: (calendars.perCollection ?? []).filter((c) => c.notOwned), said: res.text };
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'shared calendars']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','caldav','the old calendars','{"url":"https://old.example.invalid/remote.php/dav"}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','anna@example.invalid')`, [
    BOX,
    TENANT,
    CONN,
  ]);
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, name) VALUES ($1,$2,$3,'Anna')`, [MAPPING, TENANT, BOX]);
  await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'calendar',true)`, [TENANT, MAPPING]);
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

/** Made with the default, and counted: Anna's own calendar and two that others share with her. */
beforeEach(async () => {
  await sql(
    `UPDATE mailbox_mapping SET status = 'paused', name = 'Anna', source_secret_ref = NULL, updated_at = '2026-12-24T09:00:00Z',
            source_config_override = $2::jsonb WHERE id = $1`,
    [MAPPING, JSON.stringify({ ...OTHERS, ...NONE })],
  );
  await sql(`DELETE FROM migration_discovery WHERE tenant_id = $1`, [TENANT]);
  await sql(
    `INSERT INTO migration_discovery (tenant_id, mapping_id, domain, collections, items, per_collection) VALUES ($1,$2,'calendar',3,40,$3::jsonb)`,
    [
      TENANT,
      MAPPING,
      JSON.stringify([
        { name: 'Personal', items: 40 },
        { name: 'Choir', items: 120, notOwned: { path: CHOIR, owner: 'Bo', copied: false } },
        { name: 'Clinic', items: 0, notOwned: { path: CLINIC, owner: 'Cor', copied: false } },
      ]),
    ],
  );
});

describe('the tick on the page', () => {
  it('copies that calendar, in the count too, and moves nothing else of the migration', async () => {
    expect(await count()).toMatchObject({ total: 40, theirs: [{ notOwned: { copied: false } }, { notOwned: { copied: false } }] });

    const res = await choose([CHOIR]);
    expect(res.status, res.text).toBe(200);
    expect(await migration()).toEqual({
      override: { ...OTHERS, calendars: { copyNotOwned: [CHOIR] } },
      updated_at: new Date('2026-12-24T09:00:00Z'),
      name: 'Anna',
    });
    const chosen = await count();
    expect(chosen.total).toBe(160);
    expect(chosen.theirs).toEqual([
      { name: 'Choir', items: 120, notOwned: { path: CHOIR, owner: 'Bo', copied: true } },
      { name: 'Clinic', items: 0, notOwned: { path: CLINIC, owner: 'Cor', copied: false } },
    ]);

    // And taken back: the whole choice is what is sent, never a change to it.
    expect((await choose([])).status).toBe(200);
    expect((await migration()).override).toEqual({ ...OTHERS, ...NONE });
    expect((await count()).total).toBe(40);
  });

  it('sent with a change of the migration itself, does both, and that one is dated', async () => {
    expect((await put({ name: 'Anna van Dijk', calendars: { copyNotOwned: 'all' } })).status).toBe(200);
    const after = await migration();
    expect(after).toMatchObject({ name: 'Anna van Dijk', override: { ...OTHERS, calendars: { copyNotOwned: 'all' } } });
    expect((after.updated_at as Date).getTime()).toBeGreaterThan(new Date('2026-12-24T09:00:00Z').getTime());
  });

  it.each([
    ['no list', {}, 'calendars.copyNotOwned: must be the paths of the calendars to copy, or "all".'],
    ['a word that is not "all"', { copyNotOwned: 'some' }, 'calendars.copyNotOwned: must be the paths of the calendars to copy, or "all".'],
    ['a setting there is none of', { copyNotOwned: [], leaveOwned: [] }, 'calendars.leaveOwned: no such setting (expected copyNotOwned)'],
  ])('refuses %s, in the words a mapping file is refused in, and writes nothing', async (_what, calendars, words) => {
    const res = await put({ calendars });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain(JSON.stringify(words).slice(1, -1));
    expect((await migration()).override).toEqual({ ...OTHERS, ...NONE });
  });

  it('is refused once the migration is finished, in both languages, and writes nothing', async () => {
    await sql(`UPDATE mailbox_mapping SET status = 'done' WHERE id = $1`, [MAPPING]);
    const res = await choose([CHOIR]);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'lifecycle_refused',
      message: A_FINISHED_MIGRATION_COPIES_NOTHING_MORE.en,
      messageNl: A_FINISHED_MIGRATION_COPIES_NOTHING_MORE.nl,
      code: 'finished',
      from: 'done',
    });
    // *Copy everything* is refused in the same words, and somebody who ticks one calendar did not ask for that.
    expect(`${res.body.message} ${res.body.messageNl}`).not.toMatch(/everything|alles/);
    expect((await migration()).override).toEqual({ ...OTHERS, ...NONE });
  });
});

describe('what the pages are told', () => {
  it('of an account a person connected themselves: how many, and never which or whose', async () => {
    await sql(`UPDATE mailbox_mapping SET source_secret_ref = 'enc:v1:held' WHERE id = $1`, [MAPPING]);
    const left = await count();
    expect(left.theirs).toEqual([{ name: '', items: 120, notOwned: { copied: false, calendars: 2 } }]);
    expect(left.said).not.toMatch(/Choir|Clinic|Bo\b|Cor\b|shared_by/);

    // So the page can only choose all of them, or none.
    expect((await choose('all')).status).toBe(200);
    const all = await count();
    expect(all).toMatchObject({ total: 160, theirs: [{ name: '', items: 120, notOwned: { copied: true, calendars: 2 } }] });
    expect(all.said).not.toMatch(/Choir|Clinic|Bo\b|Cor\b|shared_by/);
  });

  it('nothing of the setting among what the source is reached by', async () => {
    const res = await request(app).get(`/api/migrations/${MAPPING}`);
    expect(res.status, res.text).toBe(200);
    expect(res.body.sourceConfig).toMatchObject({ user: 'anna@example.invalid', url: 'https://old.example.invalid/remote.php/dav' });
    expect(res.body.sourceConfig).not.toHaveProperty('calendars');
    expect(res.body.sourceConfig).not.toHaveProperty('recentOnly');
  });
});
