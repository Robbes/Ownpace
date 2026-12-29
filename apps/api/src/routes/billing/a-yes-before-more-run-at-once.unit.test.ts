// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A YES BEFORE MORE RUN AT ONCE (workplan 0109 T6, the path axis; the owner's
 * answers of 2026-10-04: one agreed tier for both axes, the question at
 * *Start* with both ways side by side, enforced by the server).
 *
 * The question *Start* asks before the press, and the yes that answers it,
 * over a real database with every migration applied:
 *  - the question is the server's own rule: the slots held, each migration's
 *    new ones, the smallest tier that runs it all and its monthly, and what
 *    fits now beside it;
 *  - a paused migration's paths kept their slots, so its resume takes none;
 *  - the yes is the same append-only row as a move up at the data ceiling,
 *    with `axis` `paths`, so the data ceiling moves with it;
 *  - nobody agrees to a price they were not shown, nothing is taken during
 *    the alpha, and two presses move up once;
 *  - another organisation's slots and migrations are not this one's;
 *  - each refusal says why in the one shape (workplan 0182 T3): its code, and
 *    its sentence as `message`, no longer with `reason` beside it.
 *
 * The refusal at the door, which this question asks ahead of, is held in
 * `../migrations/a-start-past-the-tier.unit.test.ts`.
 *
 * UUID family 0109f700-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations, MANAGED_TIERS } from '@openmig/managed';
import { BYTES_PER_GB, DISCOVERY_DOMAINS } from '@openmig/shared';

const TENANT = '0109f700-e29b-41d4-a716-446655440001';
const OTHER = '0109f700-e29b-41d4-a716-446655440002';
const CONN = '0109f700-e29b-41d4-a716-446655440011';
const BOX = '0109f700-e29b-41d4-a716-446655440021';
const OTHER_CONN = '0109f700-e29b-41d4-a716-446655440012';
const OTHER_BOX = '0109f700-e29b-41d4-a716-446655440022';
/** Running already, with mail, calendar and contacts: three slots held. */
const RUNNING = '0109f700-e29b-41d4-a716-446655440031';
/** Never started (no path rows): mail and calendar. */
const TWO = '0109f700-e29b-41d4-a716-446655440032';
/** Never started: mail, calendar and contacts. */
const THREE = '0109f700-e29b-41d4-a716-446655440033';
/** Never started: mail. */
const ONE = '0109f700-e29b-41d4-a716-446655440036';
/** Paused after it ran, with mail and files: its two slots kept. */
const PAUSED = '0109f700-e29b-41d4-a716-446655440034';
const OTHER_MAPPING = '0109f700-e29b-41d4-a716-446655440035';
/**
 * An organisation that copied 200 GB, said yes to Small and finished: no path
 * is held, and none ran this month. One migration of mail is set up and not
 * started (workplan 0189 T21).
 */
const QUIET = '0109f700-e29b-41d4-a716-446655440003';
const QUIET_CONN = '0109f700-e29b-41d4-a716-446655440013';
const QUIET_BOX = '0109f700-e29b-41d4-a716-446655440023';
const QUIET_MAPPING = '0109f700-e29b-41d4-a716-446655440041';
/**
 * Four more that ran and were paused: five kinds, five, five and three, so
 * eighteen slots kept. With the running three and the paused two, 23 are held,
 * one short of Small's 24 (two people since ADR-0014's amendment of 2026-12-06),
 * and past Free's 12 already.
 */
const HELD = [
  ['0109f700-e29b-41d4-a716-446655440037', DISCOVERY_DOMAINS],
  ['0109f700-e29b-41d4-a716-446655440038', DISCOVERY_DOMAINS],
  ['0109f700-e29b-41d4-a716-446655440039', DISCOVERY_DOMAINS],
  ['0109f700-e29b-41d4-a716-446655440040', DISCOVERY_DOMAINS.slice(0, 3)],
] as const;

const free = MANAGED_TIERS[0]!;
const small = MANAGED_TIERS.find((t) => t.id === 'small')!;
const medium = MANAGED_TIERS.find((t) => t.id === 'medium')!;
/** A tier's monthly in whole euros: what a move up is agreed at. */
const eur = (t: (typeof MANAGED_TIERS)[number]) => t.monthlyCents / 100;

let driver: LedgerDriver;
let tenant: string;
let role: string;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: tenant, userId: 'the-owner', userRole: role });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: billingRoutes } = await import('./index.ts');

const app = express();
app.use(express.json());
app.use('/api/billing', billingRoutes);

/** As the owner: PGlite's raw connection bypasses row security, for seeding and probing. */
async function owner(sql: string, params: unknown[] = []) {
  const conn = await driver.acquire();
  try {
    return await conn.query(sql, params);
  } finally {
    await conn.release();
  }
}

const yesTo = (tierId: string) =>
  owner(
    `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by)
     VALUES ($1, 'tier', $2, 1, 0, 'earlier')`,
    [TENANT, tierId],
  );
const asked = (...ids: string[]) => request(app).get(`/api/billing/paths?starting=${ids.join(',')}`);

/** What a yes refused for a tier that runs no more at the same time says. */
const NOT_A_STEP_UP = 'Your organisation already runs that many at the same time. Start again to see where it stands.';

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  for (const [id, conn, box] of [
    [TENANT, CONN, BOX],
    [OTHER, OTHER_CONN, OTHER_BOX],
    [QUIET, QUIET_CONN, QUIET_BOX],
  ] as const) {
    await owner('INSERT INTO tenant (id, name) VALUES ($1, $2)', [id, `org ${id.slice(-2)}`]);
    // Invoice details come first (0111 decision 14): given here, so the yes is
    // asked about the paths alone. The refusal without them is its own case.
    await owner(
      `INSERT INTO billing_party (tenant_id, kind, name, address_line1, postal_code, city, country_code) VALUES ($1, 'consumer', 'Sam de Vries', 'Dorpsstraat 1', '1234 AB', 'Ons Dorp', 'NL')`,
      [id],
    );
    await owner(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1, $2, 'source', 'imap', 'i', '{}'::jsonb, 'connected')`,
      [conn, id],
    );
    await owner(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
       VALUES ($1, $2, $3, 'user', 'm@example.invalid')`,
      [box, id, conn],
    );
  }
  const mappings: Array<[string, string, string, string, string[]]> = [
    [RUNNING, TENANT, BOX, 'active', ['email', 'calendar', 'contact']],
    // A migration set up and not yet started is paused, with no path rows.
    [TWO, TENANT, BOX, 'paused', ['email', 'calendar']],
    [THREE, TENANT, BOX, 'paused', ['email', 'calendar', 'contact']],
    [ONE, TENANT, BOX, 'paused', ['email']],
    [PAUSED, TENANT, BOX, 'paused', ['email', 'file']],
    [OTHER_MAPPING, OTHER, OTHER_BOX, 'active', ['email', 'calendar', 'contact']],
    [QUIET_MAPPING, QUIET, QUIET_BOX, 'paused', ['email']],
    ...HELD.map(([id, domains]): [string, string, string, string, string[]] => [id, TENANT, BOX, 'paused', [...domains]]),
  ];
  for (const [id, org, box, status, domains] of mappings) {
    await owner(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1, $2, $3, $4)`,
      [id, org, box, status],
    );
    for (const domain of domains) {
      await owner(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [
        org,
        id,
        domain,
      ]);
    }
  }
  // The slots held: the running migration's three, the paused ones' two and
  // eighteen, and the other organisation's three, which are not this one's.
  for (const [org, id, domain, state] of [
    ...HELD.flatMap(([id, domains]) => domains.map((domain) => [TENANT, id, domain, 'paused'] as const)),
    [TENANT, RUNNING, 'email', 'active'],
    [TENANT, RUNNING, 'calendar', 'active'],
    [TENANT, RUNNING, 'contact', 'active'],
    [TENANT, PAUSED, 'email', 'paused'],
    [TENANT, PAUSED, 'file', 'paused'],
    [OTHER, OTHER_MAPPING, 'email', 'active'],
    [OTHER, OTHER_MAPPING, 'calendar', 'active'],
    [OTHER, OTHER_MAPPING, 'contact', 'active'],
  ] as const) {
    await owner(`INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state) VALUES ($1, $2, $3, $4)`, [
      org,
      id,
      domain,
      state,
    ]);
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

/**
 * ANNOUNCED BEFORE IT HAPPENS (ADR-0014: the data floor is *"published in
 * advance, announced before it happens, and ended when the last path ends"*;
 * workplan 0189 T21, finding F30). A month in which no migration held a path
 * bills nothing, whatever was copied before. So the first start in such a
 * month brings the data's tier back, and the question at *Start* says so
 * before the press: the tier, its monthly, and the data it counts again for.
 */
describe('GET /api/billing/paths: what a start brings back, in a month in which nothing ran (0189 T21)', () => {
  const copied = (gb: number) =>
    owner(
      `INSERT INTO bytes_moved (tenant_id, bytes, alpha_bytes) VALUES ($1, $2, 0)
       ON CONFLICT (tenant_id) DO UPDATE SET bytes = EXCLUDED.bytes`,
      [QUIET, String(BigInt(gb) * BigInt(BYTES_PER_GB))],
    );
  const quietSaidYesTo = (tierId: string) =>
    owner(
      `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by)
       VALUES ($1, 'tier', $2, 1, 0, 'earlier')`,
      [QUIET, tierId],
    );

  // The meter only rises (a trigger holds it), so the cases go from less to more.
  it('says nothing of it where what was copied fits Free', async () => {
    tenant = QUIET;
    await copied(100);
    await quietSaidYesTo('small');
    const res = await asked(QUIET_MAPPING);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ held: 0, after: 1, past: false });
    expect(res.body.aPathBringsBack).toBeNull();
  });

  it('names the tier the month bills again, its monthly, and the data it counts again for', async () => {
    tenant = QUIET;
    await copied(200);
    await quietSaidYesTo('small');
    const res = await asked(QUIET_MAPPING);
    expect(res.status).toBe(200);
    // Nothing waits for a yes: Small was agreed, and one more runs within it.
    expect(res.body).toMatchObject({ held: 0, after: 1, past: false, fits: [QUIET_MAPPING] });
    expect(res.body.aPathBringsBack).toEqual({
      id: 'small',
      name: small.name,
      paths: small.paths,
      monthlyEur: eur(small),
      // Whose it is: what was copied brings Small back by itself.
      by: 'data',
      gbCounted: 200,
    });
  });

  it('says nothing of it where nothing was ever agreed: nothing climbs past a yes', async () => {
    tenant = QUIET;
    // The same 200 GB, and no yes: Free is what the month bills with a path too.
    expect((await asked(QUIET_MAPPING)).body.aPathBringsBack).toBeNull();
  });

  it('says nothing of it where a migration runs already: its path keeps the floor', async () => {
    await yesTo('medium');
    const res = await asked(TWO);
    expect(res.body).toMatchObject({ held: 23, after: 25, past: false });
    expect(res.body.aPathBringsBack).toBeNull();
  });
});

beforeEach(async () => {
  tenant = TENANT;
  role = 'owner';
  delete process.env.OWNPACE_STAGE;
  await owner('DELETE FROM data_allowance');
});

afterEach(() => {
  delete process.env.OWNPACE_STAGE;
});

describe('GET /api/billing/paths: the question at Start', () => {
  it('is not asked when the start fits the agreed tier, and everything fits', async () => {
    await yesTo('medium');
    const res = await asked(TWO, THREE);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ holds: true, held: 23, after: 28, past: false, needs: null, reason: null });
    expect(res.body.tier).toEqual({ id: 'medium', name: medium.name, paths: medium.paths, monthlyEur: eur(medium) });
    expect(res.body.fits).toEqual([TWO, THREE]);
  });

  it('past the tier: the smallest tier that runs it all, its monthly, the sentence, and what fits now', async () => {
    await yesTo('small');
    // 23 held, Small runs 24: the two kinds of TWO do not fit, nor the three of THREE.
    const res = await asked(TWO, THREE);
    expect(res.body).toMatchObject({ held: 23, after: 28, past: true, fits: [] });
    expect(res.body.needs).toEqual({ id: 'medium', name: medium.name, paths: medium.paths, monthlyEur: eur(medium) });
    expect(res.body.reason).toContain('28 migrations at the same time');
  });

  it('says which fit beside the others, in the order asked', async () => {
    await yesTo('small');
    // 23 held, Small runs 24: TWO's two do not fit, ONE's one does after it.
    const res = await asked(TWO, ONE);
    expect(res.body).toMatchObject({ held: 23, after: 26, past: true, needs: { id: 'medium' }, fits: [ONE] });
  });

  it('lets a paused migration resume, though nothing else fits: it kept its slots', async () => {
    // On Free, which runs twelve, with 23 held from the alpha.
    const res = await asked(TWO, PAUSED);
    expect(res.body).toMatchObject({ tier: { id: free.id, paths: 12 }, held: 23, after: 25, past: true });
    // Twenty-five at once is past the 24 Small runs.
    expect(res.body.needs.id).toBe('medium');
    expect(res.body.fits).toEqual([PAUSED]);
  });

  it('counts only this organisation: its slots and its migrations', async () => {
    await yesTo('small');
    const res = await asked(OTHER_MAPPING);
    expect(res.body).toMatchObject({ held: 23, after: 23, past: false, fits: [OTHER_MAPPING] });
  });

  it('still says the numbers during the alpha, where nothing waits for a yes', async () => {
    process.env.OWNPACE_STAGE = 'alpha';
    const res = await asked(TWO);
    expect(res.body).toMatchObject({ holds: false, past: true });
  });

  it('wants the migrations asked about, as ids', async () => {
    for (const res of [await request(app).get('/api/billing/paths'), await asked('not-an-id')]) {
      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: 'invalid_starting',
        message: 'Say which migrations Start would start: up to fifty ids, separated by commas.',
      });
    }
  });

  it('is for owners and admins, like the rest of billing', async () => {
    role = 'member';
    expect((await asked(TWO)).status).toBe(403);
  });
});

describe('POST /api/billing/paths/yes', () => {
  it('moves up at the monthly shown, recorded as the path axis, and the data ceiling moves with it', async () => {
    const res = await request(app).post('/api/billing/paths/yes').send({ tierId: 'medium', priceEur: eur(medium) });
    expect(res.status).toBe(200);
    expect(res.body.tier).toEqual({ id: 'medium', name: medium.name, paths: medium.paths, monthlyEur: eur(medium) });
    const rows = await owner('SELECT kind, tier_id, band_gb, price_eur, consented_by, axis FROM data_allowance');
    expect(rows.rows).toEqual([
      {
        kind: 'tier',
        tier_id: 'medium',
        band_gb: medium.dataGb,
        price_eur: eur(medium),
        consented_by: 'the-owner',
        axis: 'paths',
      },
    ]);
    // One agreed tier for both axes (the owner's "A").
    const ceiling = await request(app).get('/api/billing/ceiling');
    expect(ceiling.body.tier.id).toBe('medium');
    expect(ceiling.body.ceilingGb).toBe(medium.dataGb);
    // And the question is answered: the start fits now.
    expect((await asked(TWO, THREE)).body).toMatchObject({ past: false, fits: [TWO, THREE] });
  });

  it('refuses a price that is not the one shown, and keeps nothing', async () => {
    const res = await request(app).post('/api/billing/paths/yes').send({ tierId: 'medium', priceEur: eur(medium) + 1 });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'offer_changed',
      message: 'The price has changed since the page was shown. Look at the new price before saying yes.',
    });
    expect((await owner('SELECT count(*)::int AS n FROM data_allowance')).rows[0]).toEqual({ n: 0 });
  });

  it('refuses Extra large, at its old €80 or any price: no plan past Large (the owner, 2026-11-24)', async () => {
    for (const priceEur of [80, 40]) {
      const res = await request(app).post('/api/billing/paths/yes').send({ tierId: 'xl', priceEur });
      expect(res.status, `€${priceEur}`).toBe(409);
      expect(res.body).toEqual({ error: 'not_a_step_up', message: NOT_A_STEP_UP });
    }
    expect((await owner('SELECT count(*)::int AS n FROM data_allowance')).rows[0]).toEqual({ n: 0 });
  });

  it('refuses a tier that is not a step up', async () => {
    await yesTo('medium');
    const res = await request(app).post('/api/billing/paths/yes').send({ tierId: 'small', priceEur: eur(small) });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'not_a_step_up', message: NOT_A_STEP_UP });
  });

  it('takes no yes during the alpha, where nothing is charged', async () => {
    process.env.OWNPACE_STAGE = 'alpha';
    const res = await request(app).post('/api/billing/paths/yes').send({ tierId: 'small', priceEur: eur(small) });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'nothing_charged_during_the_alpha',
      message: 'Nothing is charged during the Alpha, so there is nothing to agree to yet.',
    });
    expect((await owner('SELECT count(*)::int AS n FROM data_allowance')).rows[0]).toEqual({ n: 0 });
  });

  it('takes one yes for two presses of the same offer', async () => {
    const yes = { tierId: 'medium', priceEur: eur(medium) };
    const [a, b] = await Promise.all([
      request(app).post('/api/billing/paths/yes').send(yes),
      request(app).post('/api/billing/paths/yes').send(yes),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((await owner('SELECT count(*)::int AS n FROM data_allowance')).rows[0]).toEqual({ n: 1 });
  });

  it('wants the tier and the price', async () => {
    const res = await request(app).post('/api/billing/paths/yes').send({ tierId: 'small' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_yes', message: 'Say the plan and the price you were shown.' });
  });

  it('is for owners and admins', async () => {
    role = 'member';
    const res = await request(app).post('/api/billing/paths/yes').send({ tierId: 'small', priceEur: eur(small) });
    expect(res.status).toBe(403);
  });
});
