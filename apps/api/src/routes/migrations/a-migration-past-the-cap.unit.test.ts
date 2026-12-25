// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION PAST THE CAP (workplan 0143 T2a, the alpha minimum).
 *
 * Every tester's migrations run on one machine, and nothing limited how many
 * one organisation could create. The organisation's own `settings.maxMappings`
 * looked like a limit and limited nothing. Through the real routes, against
 * PGlite as `app_user`:
 *
 * - the migration one past the cap is refused, 409, with the sentence, and
 *   nothing is written for it: no migration and no connection;
 * - a draft counts, and so does every other status but `done`; a finished
 *   migration does not, and another organisation's do not;
 * - the number is the deployment's: `MAX_MIGRATIONS_PER_ORGANISATION` moves it,
 *   and a value it cannot read is refused, never replaced by the default;
 * - an owner's `PUT /api/tenants/:id` with `settings.maxMappings` leaves
 *   `settings` without it;
 * - one organisation's number is the room an operator gave it, where that is
 *   more than the deployment's and while it stands, and never the plan it
 *   picked (the owner, 2026-12-25: *"A"*); `GET /api/limits` says that same
 *   number to that organisation.
 *
 * The plan names this guard as an integration test. The routes are proved
 * here, on PGlite like the other route guards. The lock, which needs two
 * connections to show a race, is `a-migration-past-the-cap.integration.test.ts`.
 *
 * It failed on both halves before T2a: the sixth migration was created, and
 * the generic update stored `maxMappings`. From the owner's decision of
 * 2026-10-14 the cap was six, Free's *"six at the same time"*; since the
 * owner's decision of 2026-12-06, plans are counted in people and Free is one
 * person's twelve, so the cap is twelve and the thirteenth is the one refused.
 * The sentence is a tester's, with its Dutch beside it.
 */

process.env.SECRET_ENCRYPTION_KEY =
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { MANAGED_TIERS, runManagedMigrations } from '@openmig/managed';
import {
  capWithRoom,
  DEFAULT_MAX_MIGRATIONS_PER_ORGANISATION,
  maxMigrationsPerOrganisationFromEnv,
  pastTheCap,
  pastTheCapSaid,
} from './migration-cap.ts';

const TENANT = '0143ca90-5d2e-4c1a-8b7f-3e9d6a2c1001';
const OTHER = '0143ca90-5d2e-4c1a-8b7f-3e9d6a2c1002';
const CONN = '0143ca90-5d2e-4c1a-8b7f-3e9d6a2c1011';
const OTHER_CONN = '0143ca90-5d2e-4c1a-8b7f-3e9d6a2c1012';
const BOX = '0143ca90-5d2e-4c1a-8b7f-3e9d6a2c1021';
const OTHER_BOX = '0143ca90-5d2e-4c1a-8b7f-3e9d6a2c1022';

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
const { default: tenantRoutes } = await import('../tenants/index.ts');
const { default: limitRoutes } = await import('../limits.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);
app.use('/api/tenants', tenantRoutes);
app.use('/api/limits', limitRoutes);

/** One statement outside any route, as the owner: the witness no route can fake. */
async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as T[];
  } finally {
    await conn.release();
  }
}

/** Migrations already there, one per status given, on the organisation's own mailbox. */
async function existing(tenantId: string, box: string, statuses: string[]): Promise<void> {
  for (const status of statuses) {
    await q(`INSERT INTO mailbox_mapping (tenant_id, source_mailbox_id, status) VALUES ($1, $2, $3)`, [
      tenantId,
      box,
      status,
    ]);
  }
}

const count = async (table: 'mailbox_mapping' | 'connection'): Promise<number> =>
  Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1`, [TENANT]))[0]!.n);

let created = 0;
/** The wizard's create, for a new pair of accounts each time so no two are the same migration. */
function create() {
  created += 1;
  const account = `tester-${created}@example.invalid`;
  return request(app)
    .post('/api/migrations')
    .send({
      name: `migration ${created}`,
      sourceType: 'imap',
      targetType: 'jmap',
      sourceConfig: { host: 'src.example.invalid', port: 993, username: account, password: 'p' },
      targetConfig: { host: 'dst.example.invalid', port: 443, username: account, password: 'p' },
      syncConfig: { domains: ['email'] },
    });
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  // Both chains, as a managed API runs on: the create reads the organisation's
  // test marker under the lock the cap takes (managed 0062, workplan 0162 T1).
  await runManagedMigrations({ driver, logger: () => {} });
  for (const [tenant, conn, box] of [
    [TENANT, CONN, BOX],
    [OTHER, OTHER_CONN, OTHER_BOX],
  ] as const) {
    await q('INSERT INTO tenant (id, name) VALUES ($1, $2)', [tenant, 'Capped']);
    await q(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1, $2, 'source', 'imap', 'i', '{}'::jsonb, 'connected')`,
      [conn, tenant],
    );
    await q(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
       VALUES ($1, $2, $3, 'user', 'seeded@example.invalid')`,
      [box, tenant, conn],
    );
  }
  // The full migration chain on a fresh cluster; see `mapping-status-audit`.
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  delete process.env.MAX_MIGRATIONS_PER_ORGANISATION;
  await q('DELETE FROM mailbox_mapping');
  await q('DELETE FROM ceiling_override');
  await q('DELETE FROM data_allowance');
});

afterEach(() => {
  delete process.env.MAX_MIGRATIONS_PER_ORGANISATION;
});

describe('creating a migration', () => {
  it('is refused one past the cap, with the sentence, and nothing is written for it', async () => {
    // A draft, a running one, one in its cutover, one in the lane after it and
    // seven more running: eleven that are not finished, so the twelfth is the
    // last one allowed.
    await existing(TENANT, BOX, ['paused', 'active', 'cutover', 'continuous', ...Array<string>(7).fill('active')]);
    expect((await create()).status).toBe(201);

    const connections = await count('connection');
    const res = await create();
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: 'migration_cap', unfinished: 12, cap: 12 });
    expect(res.body.message).toBe(pastTheCap(12, 12));
    // The tester's words (the owner, 2026-10-14): what makes room, and us to
    // contact for more, never "whoever runs this service".
    expect(res.body.message).toBe(
      'This organisation has 12 migrations that are not finished, and may have 12 at once. ' +
        'Finish or delete one before you add another, or contact us if you need more at once.',
    );
    // And the same refusal in Dutch beside it, for a Dutch screen.
    expect(res.body.messageNl).toBe(
      'Deze organisatie heeft 12 migraties die nog niet zijn afgerond, en mag er 12 tegelijk ' +
        'hebben. Rond er een af of verwijder er een voordat u een nieuwe toevoegt, of neem ' +
        'contact met ons op als u er meer tegelijk nodig hebt.',
    );
    expect(res.body.message).not.toMatch(/whoever runs/);
    // Refused before anything was written, not after.
    expect(await count('mailbox_mapping')).toBe(12);
    expect(await count('connection')).toBe(connections);
  });

  it('does not count a finished migration', async () => {
    // Eleven that are not finished and three that are: the twelfth is allowed,
    // and the three finished ones do not make it the fifteenth.
    await existing(TENANT, BOX, ['paused', ...Array<string>(10).fill('active'), 'done', 'done', 'done']);
    expect((await create()).status).toBe(201);
    const res = await create();
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ unfinished: 12, cap: 12 });
  });

  it('does not count another organisation’s', async () => {
    await existing(OTHER, OTHER_BOX, Array<string>(12).fill('active'));
    expect((await create()).status).toBe(201);
  });
});

/**
 * ONE ORGANISATION'S NUMBER (the owner, 2026-12-24 and 2026-12-25). The room
 * is the row `operator.sh ceilings` writes, planted here as the owner, which
 * no request can do: `app_user` may read the table and nothing else.
 */
describe('the room an operator gave one organisation', () => {
  /** The operator's room, as the command writes it: migrations at the same time, data, and its last moment. */
  const room = (tenantId: string, paths: number, until: 'NULL' | 'yesterday' | 'tomorrow' = 'NULL') =>
    q(
      `INSERT INTO ceiling_override (tenant_id, paths, data_gb, until, set_by)
       VALUES ($1, $2, 150, ${
         until === 'NULL' ? 'NULL' : until === 'yesterday' ? "now() - interval '1 day'" : "now() + interval '1 day'"
       }, 'operator.sh test')`,
      [tenantId, paths],
    );
  const saidBeforeStart = async (): Promise<number> => (await request(app).get('/api/limits')).body.unfinishedMigrations;

  it('raises the cap to its number: the thirteenth and the fourteenth are made, and the fifteenth is refused by it', async () => {
    await existing(TENANT, BOX, Array<string>(12).fill('active'));
    expect((await create()).status, 'without room the thirteenth is refused').toBe(409);
    expect(await saidBeforeStart()).toBe(12);

    await room(TENANT, 14, 'tomorrow');
    expect(await saidBeforeStart(), 'the page says the number this organisation is held to').toBe(14);
    expect((await create()).status).toBe(201);
    expect((await create()).status).toBe(201);
    const res = await create();
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: 'migration_cap', unfinished: 14, cap: 14 });
    expect(res.body.message).toBe(pastTheCap(14, 14));
    expect(res.body.messageNl).toBe(pastTheCapSaid(14, 14).nl);
    expect(await count('mailbox_mapping')).toBe(14);
  });

  it('is no room once its day has passed', async () => {
    await existing(TENANT, BOX, Array<string>(12).fill('active'));
    await room(TENANT, 40, 'yesterday');
    expect(await saidBeforeStart()).toBe(12);
    const res = await create();
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ unfinished: 12, cap: 12 });
  });

  it('lowers nothing: room under the deployment’s number leaves that number', async () => {
    await existing(TENANT, BOX, Array<string>(11).fill('active'));
    await room(TENANT, 5);
    expect(await saidBeforeStart()).toBe(12);
    expect((await create()).status, 'the twelfth').toBe(201);
    expect((await create()).body).toMatchObject({ unfinished: 12, cap: 12 });
  });

  it('is its own organisation’s: another one’s room raises nothing here', async () => {
    await existing(TENANT, BOX, Array<string>(12).fill('active'));
    await room(OTHER, 40);
    expect(await saidBeforeStart()).toBe(12);
    expect((await create()).body).toMatchObject({ error: 'migration_cap', unfinished: 12, cap: 12 });
  });

  it('is the only thing that raises it: the plan an organisation picked does not (the owner, 2026-12-25: “A”)', async () => {
    // Large, said yes to on every axis there is. During the Alpha that costs nothing.
    for (const axis of ['data', 'paths', 'pick']) {
      await q(
        `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by, axis)
         VALUES ($1, 'tier', 'large', 6000, 0, 'pat', $2)`,
        [TENANT, axis],
      );
    }
    await existing(TENANT, BOX, Array<string>(12).fill('active'));
    expect(await saidBeforeStart()).toBe(12);
    expect((await create()).body).toMatchObject({ error: 'migration_cap', unfinished: 12, cap: 12 });
  });

  it('leaves a deployment’s own higher number standing', async () => {
    process.env.MAX_MIGRATIONS_PER_ORGANISATION = '16';
    await existing(TENANT, BOX, Array<string>(15).fill('active'));
    await room(TENANT, 14);
    expect(await saidBeforeStart()).toBe(16);
    expect((await create()).status, 'the sixteenth').toBe(201);
    expect((await create()).body).toMatchObject({ unfinished: 16, cap: 16 });
  });

  it('is the higher of the two numbers, and the deployment’s where there is no room', () => {
    expect(capWithRoom(12, null)).toBe(12);
    expect(capWithRoom(12, { paths: 40 })).toBe(40);
    expect(capWithRoom(12, { paths: 12 })).toBe(12);
    expect(capWithRoom(12, { paths: 5 })).toBe(12);
    expect(capWithRoom(30, { paths: 14 })).toBe(30);
  });
});

describe('the cap is the deployment’s', () => {
  it('is twelve, one person on Free, unless MAX_MIGRATIONS_PER_ORGANISATION says otherwise', () => {
    // The owner's decision of 2026-12-06: plans are counted in people, and each
    // person counts for twelve at the same time. It was six (2026-10-14), and
    // T0's provisional five before that.
    expect(DEFAULT_MAX_MIGRATIONS_PER_ORGANISATION).toBe(12);
    expect(maxMigrationsPerOrganisationFromEnv(undefined)).toBe(12);
    expect(maxMigrationsPerOrganisationFromEnv('')).toBe(12);
    expect(maxMigrationsPerOrganisationFromEnv(' ')).toBe(12);
    expect(maxMigrationsPerOrganisationFromEnv('24')).toBe(24);
  });

  it('is what Free runs at the same time, so the cap and the plan say one number', () => {
    expect(MANAGED_TIERS[0]!.id).toBe('free');
    expect(DEFAULT_MAX_MIGRATIONS_PER_ORGANISATION).toBe(MANAGED_TIERS[0]!.paths);
  });

  it('says one migration in the singular, in both languages', () => {
    expect(pastTheCapSaid(1, 1)).toEqual({
      en:
        'This organisation has 1 migration that is not finished, and may have 1 at once. ' +
        'Finish or delete one before you add another, or contact us if you need more at once.',
      nl:
        'Deze organisatie heeft 1 migratie die nog niet is afgerond, en mag er 1 tegelijk ' +
        'hebben. Rond er een af of verwijder er een voordat u een nieuwe toevoegt, of neem ' +
        'contact met ons op als u er meer tegelijk nodig hebt.',
    });
  });

  it('refuses a value it cannot read, naming it, rather than holding the default', () => {
    for (const raw of ['0', '-1', '2.5', 'ten']) {
      expect(() => maxMigrationsPerOrganisationFromEnv(raw), raw).toThrow(
        `MAX_MIGRATIONS_PER_ORGANISATION must be a whole number, at least 1 — got "${raw}"`,
      );
    }
  });

  it('is what the create route holds', async () => {
    process.env.MAX_MIGRATIONS_PER_ORGANISATION = '2';
    await existing(TENANT, BOX, ['paused']);
    expect((await create()).status).toBe(201);
    const res = await create();
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(pastTheCap(2, 2));

    // And one it cannot read creates nothing, rather than twelve.
    process.env.MAX_MIGRATIONS_PER_ORGANISATION = 'ten';
    await q('DELETE FROM mailbox_mapping');
    expect((await create()).status).toBe(500);
    expect(await count('mailbox_mapping')).toBe(0);
  });
});

describe('the organisation’s own limits, which limited nothing', () => {
  it('are no longer stored by the generic update', async () => {
    await q(`UPDATE tenant SET settings = '{"slug":"capped"}'::jsonb WHERE id = $1`, [TENANT]);
    const res = await request(app)
      .put(`/api/tenants/${TENANT}`)
      .send({ settings: { maxMappings: 50, maxUsers: 50 } });
    expect(res.status).toBe(200);
    const [row] = await q<{ settings: Record<string, unknown> }>(
      'SELECT settings FROM tenant WHERE id = $1',
      [TENANT],
    );
    expect(row!.settings).toEqual({ slug: 'capped' });
  });

  it('leave the rename working', async () => {
    const res = await request(app).put(`/api/tenants/${TENANT}`).send({ name: 'Capped Again' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Capped Again');
  });
});
