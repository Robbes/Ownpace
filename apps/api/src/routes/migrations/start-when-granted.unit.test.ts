// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * START WHEN GRANTED, PER PERSON (ADR-0035's amendment; the owner,
 * 2026-10-03: *"Yes, but after the move was started in the first place. After
 * preflight the start needs to be given at least once, the grant may arrive
 * later."*, and *"Per person"*; and, asked whether the move must be running or
 * only have been started, *"was ever started"*).
 *
 * Anna's move runs: their IMAP mailbox was started. Three of their migrations
 * read a Google account: one never ran, one ran and was paused, and one runs.
 * Bram has one migration, never started, and nothing running; one migration
 * belongs to nobody. When a grant lands:
 *
 *  - Anna's draft starts: `active`, its path, the change recorded `via:
 *    'grant'` by the link, and its first pass enqueued;
 *  - nothing else moves;
 *  - it starts though Anna's move is paused or finished since, and a migration
 *    Anna's owner paused after it ran stays paused;
 *  - one that runs is asked for a pass at once (2026-12-23), by *Sync now*'s own
 *    press: it had failed on the sign-in this grant renews, and the back-off had
 *    slowed it to as little as one pass a day. Not one that is paused or
 *    finished, not in a closed organisation, and not while a hold is on;
 *  - while an operator hold is on, no pass starts, and the draft becomes active
 *    all the same, so the tick starts it when the hold is lifted (2026-12-23):
 *    it stayed a draft for ever, though its person's page said that it starts
 *    by itself;
 *  - *Start* on a draft that waits says it will start by itself, for Anna's
 *    and not for Bram's.
 *
 * PGlite as `app_user`, both chains. The task client is the one thing
 * stubbed; `authenticate` is stubbed for the route.
 */

process.env.SECRET_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { SecretStore } from '@openmig/core/secret-store';

// UUID family 0153d7e0-…, unused elsewhere in the repo.
const U = (n: string) => `0153d7e0-e29b-41d4-a716-4466554430${n}`;
const TENANT = U('01');
const GOOGLE = U('11');
const IMAP = U('12');
/** Anna's: their IMAP mailbox, running: their move was started. */
const RUNNING = U('31');
/** Anna's: a Google account, never started. The one a grant starts. */
const DRAFT = U('32');
/** Anna's: a Google account that ran, and that the owner paused. */
const PAUSED = U('33');
/** Anna's: a Google account that runs already. */
const ALSO_RUNNING = U('34');
/** Bram's one migration, never started; nothing of theirs was ever started. */
const BRAMS = U('35');
/** Nobody's. */
const NOBODYS = U('36');
const ANNA = U('41');
/** Anna's own Soverin account, saved for them with no password (workplan 0174). */
const SOVERIN = U('13');
const SOVERIN_BOX = U('51');
const BRAM = U('42');

let driver: LedgerDriver;
const enqueued: Array<{ taskId: string; payload: Record<string, unknown>; options: Record<string, unknown> }> = [];
/** A migration whose enqueue fails, as an unreachable queue makes one fail. */
let failingFor: string | undefined;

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
vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (__testing__/a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('../../__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), (taskId: string, payload: Record<string, unknown>, options: Record<string, unknown>) => {
      if (failingFor !== undefined && payload.mappingId === failingFor) throw new Error('the queue hung up');
      enqueued.push({ taskId, payload, options });
      return `run-${enqueued.length}`;
  }),
);

const { startWhenGranted } = await import('./start-when-granted.ts');
const { default: migrationRoutes } = await import('./index.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);

async function q(sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sql, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

const statusOf = async (id: string) => (await q('SELECT status FROM mailbox_mapping WHERE id = $1', [id]))[0]?.status;

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });

  const encrypted = (creds: Record<string, string>) => JSON.stringify(SecretStore.encryptCredentials(creds).encrypted);
  await q('INSERT INTO tenant (id, name) VALUES ($1, $2)', [TENANT, 'Acme Legal']);
  // Room for everything this file runs at the same time: an agreed Extra
  // large (workplan 0109 T6). This file is not about the tier's paths, which
  // `a-start-past-the-tier.unit.test.ts` holds.
  await q(
    `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by)
     VALUES ($1, 'tier', 'large', 6000, 0, 'room for the test')`,
    [TENANT],
  );
  // A Google source with the organisation's client and no token: what a
  // migration holds while it waits for its person to connect.
  await q(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
     VALUES ($1,$3,'source','gmail','g','{}'::jsonb,'connected',$4),
            ($2,$3,'source','imap','i','{}'::jsonb,'connected',$5)`,
    [
      GOOGLE,
      IMAP,
      TENANT,
      encrypted({ username: 'anna@gmail.com', clientId: 'cid', clientSecret: 'csec' }),
      encrypted({ username: 'anna@old.example', password: 'p' }),
    ],
  );
  const mappings: Array<[string, string]> = [
    [RUNNING, IMAP],
    [DRAFT, GOOGLE],
    [PAUSED, GOOGLE],
    [ALSO_RUNNING, GOOGLE],
    [BRAMS, GOOGLE],
    [NOBODYS, GOOGLE],
  ];
  for (const [id, connection] of mappings) {
    // A mailbox of its own each, so no two migrations share a pair.
    const box = id.replace(/30(\d\d)$/, '20$1');
    await q(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','m@example.invalid')`,
      [box, TENANT, connection],
    );
    await q(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'paused')`, [
      id,
      TENANT,
      box,
    ]);
    await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'email',true)`, [
      TENANT,
      id,
    ]);
  }
  await q(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1,$3,'Anna'), ($2,$3,'Bram')`, [ANNA, BRAM, TENANT]);
  for (const [m, p] of [
    [RUNNING, ANNA],
    [DRAFT, ANNA],
    [PAUSED, ANNA],
    [ALSO_RUNNING, ANNA],
    [BRAMS, BRAM],
  ]) {
    await q('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [m, p, TENANT]);
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  enqueued.length = 0;
  await q('DELETE FROM platform_pause');
  await q(`UPDATE mailbox_mapping SET status = 'paused' WHERE tenant_id = $1`, [TENANT]);
  await q(`UPDATE mailbox_mapping SET status = 'active' WHERE id IN ($1, $2)`, [RUNNING, ALSO_RUNNING]);
  await q('DELETE FROM path_lifecycle WHERE tenant_id = $1', [TENANT]);
  // The ones that ran have their paths; a draft has none.
  for (const [id, state] of [
    [RUNNING, 'active'],
    [ALSO_RUNNING, 'active'],
    [PAUSED, 'paused'],
  ]) {
    await q(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, updated_at)
       VALUES ($1,$2,'email',$3,now(),now())`,
      [TENANT, id, state],
    );
  }
  await q('DELETE FROM audit_log WHERE tenant_id = $1', [TENANT]);
  // The grant has landed on the draft: what every caller of
  // `startWhenGranted` has just written (workplan 0174 holds both sides).
  await q('UPDATE mailbox_mapping SET source_secret_ref = $2, target_mailbox_id = NULL WHERE id = $1', [
    DRAFT,
    JSON.stringify(SecretStore.encryptCredentials({ refreshToken: '1//granted' }).encrypted),
  ]);
});

/**
 * WHAT THEY FAILED ON IS ANSWERED (2026-12-30). A pass had said of these
 * migrations that a sign-in ended; the grant is that sign-in, given again. A
 * pass that begins keeps the failure before it, so the person's link asked
 * them again for as long as the first pass with the new one ran.
 */
describe('what a pass had said of the migrations a grant lands on', () => {
  const failedOn = async (id: string, side: 'source' | 'target', category = 'auth_expired') =>
    void (await q(
      `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, last_error, last_error_category, failed_side)
       VALUES ($1, $2, 'email', 'failed', 'the provider’s words', $3, $4)`,
      [TENANT, id, category, side],
    ));
  const saidOf = async () =>
    Object.fromEntries(
      (await q('SELECT mapping_id, state, last_error_category FROM migration_status WHERE tenant_id = $1', [TENANT])).map(
        (r) => [r.mapping_id, [r.state, r.last_error_category]],
      ),
    );
  beforeEach(async () => {
    await q('DELETE FROM migration_status WHERE tenant_id = $1', [TENANT]);
  });

  it('goes on the side the grant is for, before a pass is asked for, whether or not one starts', async () => {
    await failedOn(ALSO_RUNNING, 'source');
    await failedOn(PAUSED, 'source');
    await failedOn(RUNNING, 'source');
    await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [PAUSED, ALSO_RUNNING], side: 'source' });
    expect(await saidOf()).toEqual({
      [ALSO_RUNNING]: ['in_progress', null],
      [PAUSED]: ['in_progress', null],
      // The grant did not land on this one.
      [RUNNING]: ['failed', 'auth_expired'],
    });
    expect(enqueued.map((e) => e.payload.mappingId)).toEqual([ALSO_RUNNING]);
  });

  it('stays where the grant is for the other account, or where a sign-in mends nothing', async () => {
    await failedOn(ALSO_RUNNING, 'target');
    await failedOn(RUNNING, 'source', 'source_refused');
    await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [RUNNING, ALSO_RUNNING], side: 'source' });
    expect(await saidOf()).toEqual({
      [ALSO_RUNNING]: ['failed', 'auth_expired'],
      [RUNNING]: ['failed', 'source_refused'],
    });
  });

  it('goes while a hold is on too: no pass starts, and nobody is asked for what they gave', async () => {
    await failedOn(ALSO_RUNNING, 'source');
    await q(`INSERT INTO platform_pause (message, started_by) VALUES ('Updating.', 'operator-sub')`);
    await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [ALSO_RUNNING], side: 'source' });
    expect(await saidOf()).toEqual({ [ALSO_RUNNING]: ['in_progress', null] });
    expect(enqueued).toEqual([]);
  });
});

describe('a grant lands on a migration of a person whose move was started', () => {
  it('starts the one that never ran: active, its path, the change recorded by the grant, and its first pass', async () => {
    expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [DRAFT], side: 'source' })).toEqual([DRAFT]);

    expect(await statusOf(DRAFT)).toBe('active');
    expect(await q('SELECT state FROM path_lifecycle WHERE mapping_id = $1', [DRAFT])).toEqual([{ state: 'active' }]);
    const recorded = await q(`SELECT actor, detail FROM audit_log WHERE action = 'mapping.status'`);
    expect(recorded).toEqual([
      { actor: 'grant-link', detail: { mappingId: DRAFT, from: 'paused', to: 'active', via: 'grant' } },
    ]);
    expect(enqueued).toEqual([
      {
        taskId: 'run-delta-sync',
        payload: { tenantId: TENANT, mappingId: DRAFT },
        options: { tags: [`tenant:${TENANT}`, `mapping:${DRAFT}`], serializeBy: DRAFT },
      },
    ]);
  });

  it('moves none of the rest: one the owner paused after it ran, and one that runs', async () => {
    expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [PAUSED, ALSO_RUNNING], side: 'source' })).toEqual([]);
    expect(await statusOf(PAUSED)).toBe('paused');
    expect(await statusOf(ALSO_RUNNING)).toBe('active');
    expect(enqueued.map((e) => e.payload.mappingId), 'the paused one was asked for a pass').not.toContain(PAUSED);
    expect(await q(`SELECT 1 FROM audit_log WHERE action = 'mapping.status'`)).toEqual([]);
  });

  it('past the agreed tier, leaves it a draft and throws nothing: the owner is asked at Start (0109 T6)', async () => {
    // Without the room this file's setup agreed to, and with four more kinds
    // in each of the two migrations of Anna's that run and one more in the one
    // the owner paused, Anna's twelve slots are as many as Free runs already
    // (twelve since 2026-12-06), and the draft would add a thirteenth.
    await q('DELETE FROM data_allowance WHERE tenant_id = $1', [TENANT]);
    const more: Array<[string, string, string]> = [
      ...['calendar', 'contact', 'file', 'task'].map((d): [string, string, string] => [ALSO_RUNNING, d, 'active']),
      ...['calendar', 'contact', 'file', 'task'].map((d): [string, string, string] => [RUNNING, d, 'active']),
      [PAUSED, 'calendar', 'paused'],
    ];
    try {
      for (const [mapping, domain, state] of more) {
        await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)`, [
          TENANT,
          mapping,
          domain,
        ]);
        await q(
          `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at, updated_at)
           VALUES ($1,$2,$3,$4,now(),now())`,
          [TENANT, mapping, domain, state],
        );
      }
      expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [DRAFT], side: 'source' })).toEqual([]);
      expect(await statusOf(DRAFT)).toBe('paused');
      expect(await q('SELECT state FROM path_lifecycle WHERE mapping_id = $1', [DRAFT])).toEqual([]);
      expect(enqueued).toEqual([]);
    } finally {
      for (const mapping of [ALSO_RUNNING, RUNNING, PAUSED]) {
        await q(`DELETE FROM path_lifecycle WHERE mapping_id = $1 AND domain <> 'email'`, [mapping]);
        await q(`DELETE FROM scope_selection WHERE mapping_id = $1 AND domain <> 'email'`, [mapping]);
      }
      await q(
        `INSERT INTO data_allowance (tenant_id, kind, tier_id, band_gb, price_eur, consented_by)
         VALUES ($1, 'tier', 'large', 6000, 0, 'room for the test')`,
        [TENANT],
      );
    }
  });

  it('while an operator hold is open, starts no pass, and leaves the draft for the tick to start', async () => {
    await q(`INSERT INTO platform_pause (message, started_by) VALUES ('Updating.', 'operator-sub')`);
    expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [DRAFT], side: 'source' })).toEqual([DRAFT]);
    // Active, with its path and the record of it, as without a hold: what the
    // tick picks up on its first run after the hold is lifted.
    expect(await statusOf(DRAFT)).toBe('active');
    expect(await q('SELECT state FROM path_lifecycle WHERE mapping_id = $1', [DRAFT])).toEqual([{ state: 'active' }]);
    expect(await q(`SELECT 1 FROM audit_log WHERE action = 'mapping.status'`)).toHaveLength(1);
    expect(enqueued, 'a pass was started during a hold').toEqual([]);
  });

  it('starts nothing of a closed organisation, not even its row', async () => {
    await q(`UPDATE tenant SET status = 'closed' WHERE id = $1`, [TENANT]);
    try {
      expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [DRAFT, ALSO_RUNNING], side: 'source' })).toEqual([]);
      expect(await statusOf(DRAFT)).toBe('paused');
      expect(enqueued).toEqual([]);
    } finally {
      await q(`UPDATE tenant SET status = 'active' WHERE id = $1`, [TENANT]);
    }
  });
});

describe('a grant lands on a migration that runs (2026-12-23)', () => {
  const pressed = () => enqueued.map((e) => e.payload.mappingId);

  it('asks for a pass at once, as Sync now does, and does not wait for the back-off', async () => {
    expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [ALSO_RUNNING], side: 'source' })).toEqual([]);
    expect(enqueued).toEqual([
      {
        taskId: 'run-delta-sync',
        payload: { tenantId: TENANT, mappingId: ALSO_RUNNING },
        options: { tags: [`tenant:${TENANT}`, `mapping:${ALSO_RUNNING}`], serializeBy: ALSO_RUNNING },
      },
    ]);
  });

  it('asks for each that runs once, beside the draft it starts, and for none that is paused or finished', async () => {
    await q(`UPDATE mailbox_mapping SET status = 'done' WHERE id = $1`, [RUNNING]);
    await q(`UPDATE path_lifecycle SET state = 'done' WHERE mapping_id = $1`, [RUNNING]);
    expect(
      await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [DRAFT, PAUSED, RUNNING, ALSO_RUNNING], side: 'source' }),
    ).toEqual([DRAFT]);
    expect(pressed().sort()).toEqual([DRAFT, ALSO_RUNNING].sort());
  });

  it('asks for none of one whose access is still taken back: its other account waits for a new grant', async () => {
    await q('UPDATE mailbox_mapping SET grant_withdrawn_at = now() WHERE id = $1', [ALSO_RUNNING]);
    try {
      await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [ALSO_RUNNING], side: 'source' });
      expect(enqueued).toEqual([]);
    } finally {
      await q('UPDATE mailbox_mapping SET grant_withdrawn_at = NULL WHERE id = $1', [ALSO_RUNNING]);
    }
  });

  it('asks for none while an operator hold is on', async () => {
    await q(`INSERT INTO platform_pause (message, started_by) VALUES ('Updating.', 'operator-sub')`);
    await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [ALSO_RUNNING], side: 'source' });
    expect(enqueued).toEqual([]);
  });

  it('asks for the others when one press fails, and never throws: the grant has landed', async () => {
    failingFor = ALSO_RUNNING;
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [ALSO_RUNNING, RUNNING], side: 'source' })).toEqual([]);
      expect(pressed()).toEqual([RUNNING]);
      expect(said.mock.calls.flat().join(' ')).toContain(ALSO_RUNNING);
    } finally {
      failingFor = undefined;
      said.mockRestore();
    }
  });
});

describe('a grant lands where no move was ever started', () => {
  it('starts nothing of a person nothing of whose was ever started, or of nobody', async () => {
    expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [BRAMS, NOBODYS], side: 'source' })).toEqual([]);

    for (const id of [BRAMS, NOBODYS]) expect(await statusOf(id)).toBe('paused');
    expect(enqueued).toEqual([]);
  });
});

describe('a grant lands on a move started before and paused or finished since (the owner: "was ever started")', () => {
  it('starts the draft though nothing of Anna’s runs now, and leaves the migration paused after it ran as it is', async () => {
    // Anna's move, paused since it was started: their paths stay, which is what says it was.
    await q(`UPDATE mailbox_mapping SET status = 'paused' WHERE id IN ($1, $2)`, [RUNNING, ALSO_RUNNING]);
    expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [DRAFT, PAUSED], side: 'source' })).toEqual([DRAFT]);

    expect(await statusOf(DRAFT)).toBe('active');
    // A migration's own pause stands, and nothing asks for a pass of it.
    expect(await statusOf(PAUSED)).toBe('paused');
    expect(enqueued.map((e) => e.payload.mappingId)).toEqual([DRAFT]);
  });

  it('starts the draft once the rest of Anna’s move has finished', async () => {
    await q(`UPDATE mailbox_mapping SET status = 'done' WHERE id IN ($1, $2, $3)`, [RUNNING, ALSO_RUNNING, PAUSED]);
    expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [DRAFT], side: 'source' })).toEqual([DRAFT]);
    expect(await statusOf(DRAFT)).toBe('active');
  });
});

describe('a grant lands on one side while the other still waits (workplan 0174 §4.2)', () => {
  it('starts nothing while the destination has no password, and starts once it has one', async () => {
    await q(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1,$2,'target','soverin','s','{"host":"dav.example.org","username":"anna@example.org"}'::jsonb,'connected')
       ON CONFLICT (id) DO UPDATE SET secret_ref = NULL`,
      [SOVERIN, TENANT],
    );
    await q(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','anna@example.org')
       ON CONFLICT (id) DO NOTHING`,
      [SOVERIN_BOX, TENANT, SOVERIN],
    );
    await q('UPDATE mailbox_mapping SET target_mailbox_id = $2 WHERE id = $1', [DRAFT, SOVERIN_BOX]);

    // The source's grant is in; the destination waits for its person's password.
    expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [DRAFT], side: 'source' })).toEqual([]);
    expect(await statusOf(DRAFT)).toBe('paused');
    expect(enqueued).toEqual([]);

    // The second grant lands: the destination's password.
    await q('UPDATE connection SET secret_ref = $2 WHERE id = $1', [
      SOVERIN,
      JSON.stringify(SecretStore.encryptCredentials({ password: 'theirs' }).encrypted),
    ]);
    expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [DRAFT], side: 'source' })).toEqual([DRAFT]);
    expect(await statusOf(DRAFT)).toBe('active');
  });

  it('starts nothing while the source has no way in, whatever lands on the destination', async () => {
    await q('UPDATE mailbox_mapping SET source_secret_ref = NULL WHERE id = $1', [DRAFT]);
    expect(await startWhenGranted(driver, { tenantId: TENANT, mappingIds: [DRAFT], side: 'source' })).toEqual([]);
    expect(await statusOf(DRAFT)).toBe('paused');
  });
});

describe('Start on a migration that waits for its grant', () => {
  beforeEach(async () => {
    // Nothing has landed: the draft waits for its person.
    await q('UPDATE mailbox_mapping SET source_secret_ref = NULL WHERE id = $1', [DRAFT]);
  });

  it('says it starts by itself once its person has connected, when their move was started, paused since or not', async () => {
    for (const status of ['active', 'paused']) {
      await q(`UPDATE mailbox_mapping SET status = $3 WHERE id IN ($1, $2)`, [RUNNING, ALSO_RUNNING, status]);
      const res = await request(app).post(`/api/migrations/${DRAFT}/start`).send({});
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ error: 'awaiting_grant', startsWhenGranted: true });
      expect(res.body.message).toMatch(
        / It starts by itself once Anna has connected: another migration of theirs has been started\.$/,
      );
      expect(res.body.messageNl).toMatch(
        /^Deze migratie kan nog niet starten: .* Zodra Anna verbonden is, start deze vanzelf: een andere migratie van deze persoon is al gestart\.$/,
      );
    }
    expect(await statusOf(DRAFT)).toBe('paused');
  });

  it('says only that it waits, when nothing of theirs was ever started', async () => {
    const res = await request(app).post(`/api/migrations/${BRAMS}/start`).send({});
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('awaiting_grant');
    expect(res.body.startsWhenGranted).toBeUndefined();
    expect(res.body.message).not.toMatch(/starts by itself/);
    expect(res.body.messageNl).not.toMatch(/start deze vanzelf/);
    expect(res.body).not.toHaveProperty('reason');
  });
});
