// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION OF ONLY THE LAST 90 DAYS, AT THE DOORS THAT WOULD CLOSE IT
 * (workplan 0170 D8 and §5.3; 2026-12-23).
 *
 * The owner: *"D8: no, not before"*. Such a migration is not switched over
 * before *Copy everything*, and the cutover's doors and the status update
 * refused it. Three doors did not ask: a data type's End and its Keep
 * copying, each of which is its cutover too, and the whole migration's
 * Finish. They took three months of mail as if it were the whole account.
 *
 * Its report says what it holds, never *complete*, and the progress read says
 * that it is one, so no page says *Ready to switch* of it. And what *Copy
 * everything* does to a data type whose window was in: its first copy is open
 * again. It kept its completed pass, so the page said it was kept in step, and
 * could be switched over, while nothing older had been copied yet. The check,
 * the counts and the mail about the first copy were of those 90 days too, and
 * go with them; a new count is asked for, and nothing that becomes of it
 * undoes the press. A finished migration is not broadened: nothing older
 * would come.
 *
 * The real routes over a real in-process ledger, both chains; the queue is
 * stood in for.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { A_FINISHED_MIGRATION_COPIES_NOTHING_MORE, A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED } from '@openmig/shared';

// UUID family 0170d800-…, unused elsewhere in the repo.
const TENANT = '0170d800-e29b-41d4-a716-446655440001';
const CONN = '0170d800-e29b-41d4-a716-446655440011';
const BOX = '0170d800-e29b-41d4-a716-446655440021';
const MAPPING = '0170d800-e29b-41d4-a716-446655440031';
/** Another migration of the same organisation, whose person is somebody else. */
const OTHER = '0170d800-e29b-41d4-a716-446655440032';
const ROBIN = '0170d800-e29b-41d4-a716-446655440041';
const SAM = '0170d800-e29b-41d4-a716-446655440042';

let driver: LedgerDriver;
const enqueued: Array<{ taskId: string; payload: Record<string, unknown>; options: Record<string, unknown> }> = [];
/** The queue cannot be reached, as a jobs database that is down leaves it. */
let queueDown = false;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'robin', userRole: 'owner' });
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
  (await import('../../__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), (taskId, payload, options) => {
    if (queueDown) throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    enqueued.push({ taskId, payload, options });
    return `run-${enqueued.length}`;
  }),
);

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

const RECENT = { userId: '42', recentOnly: { days: 90, anchor: '2026-11-24T10:00:00.000Z' } };

const migration = async () =>
  (await sql(`SELECT status, source_config_override AS override FROM mailbox_mapping WHERE id = $1`, [MAPPING]))[0];
const phases = async () =>
  (await sql(`SELECT domain, state FROM path_lifecycle WHERE mapping_id = $1 ORDER BY domain`, [MAPPING])).map(
    (r) => `${r.domain} ${r.state}`,
  );
const firstCopies = async () =>
  (
    await sql(
      `SELECT domain, state, completed_at IS NOT NULL AS done FROM migration_status WHERE mapping_id = $1 ORDER BY domain`,
      [MAPPING],
    )
  ).map((r) => `${r.domain} ${r.state} ${r.done ? 'copied once' : 'still copying'}`);
const counted = async (mappingId: string) =>
  (await sql(`SELECT domain FROM migration_discovery WHERE mapping_id = $1 ORDER BY domain`, [mappingId])).map((r) => r.domain);
const told = async () =>
  (await sql(`SELECT display_name, first_copy_announced_at IS NOT NULL AS told FROM person ORDER BY display_name`)).map(
    (r) => `${r.display_name} ${r.told ? 'was told' : 'is still to be told'}`,
  );
/** What the pages that say a stage read of each migration. */
const progress = async () => {
  const { mappings } = (await request(app).get('/api/migrations/progress')).body as {
    mappings: Array<{ mappingId: string; check: { state: string }; recentOnly?: true }>;
  };
  return Object.fromEntries(mappings.map((m) => [m.mappingId, { check: m.check.state, recentOnly: m.recentOnly }]));
};
/** *Copy everything*, as its button sends it. */
const copyEverything = () => request(app).put(`/api/migrations/${MAPPING}`).send({ recentOnly: false });

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'a trial of a destination']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','imap','i','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','robin@example.org')`,
    [BOX, TENANT, CONN],
  );
  for (const id of [MAPPING, OTHER]) {
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, target_folder_prefix) VALUES ($1,$2,$3,'active',$4)`, [
      id,
      TENANT,
      BOX,
      id === OTHER ? 'Elsewhere' : null,
    ]);
  }
  for (const [id, name, mappingId] of [
    [ROBIN, 'Robin', MAPPING],
    [SAM, 'Sam', OTHER],
  ]) {
    await sql('INSERT INTO person (id, tenant_id, display_name) VALUES ($1,$2,$3)', [id, TENANT, name]);
    await sql('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [mappingId, id, TENANT]);
  }
  for (const domain of ['email', 'contact']) {
    await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)`, [
      TENANT,
      MAPPING,
      domain,
    ]);
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

/**
 * Running, its window and its contacts both in, counted, its check passed and
 * its person told: as complete as such a migration gets. The other one is as
 * far, over everything.
 */
beforeEach(async () => {
  enqueued.length = 0;
  queueDown = false;
  await sql(`DELETE FROM platform_pause`);
  await sql(`DELETE FROM migration_discovery WHERE tenant_id = $1`, [TENANT]);
  await sql(`DELETE FROM verification_run WHERE tenant_id = $1`, [TENANT]);
  await sql(`UPDATE person SET first_copy_announced_at = now() WHERE tenant_id = $1`, [TENANT]);
  for (const id of [MAPPING, OTHER]) {
    for (const domain of ['email', 'contact']) {
      await sql(
        `INSERT INTO migration_discovery (tenant_id, mapping_id, domain, collections, items) VALUES ($1,$2,$3,1,1200)`,
        [TENANT, id, domain],
      );
    }
    await sql(
      `INSERT INTO verification_run (tenant_id, mapping_id, state, finished_at, report) VALUES ($1,$2,'done',now(),$3::jsonb)`,
      [TENANT, id, JSON.stringify({ [id]: { canProceedToCutover: true } })],
    );
  }
  await sql(`UPDATE mailbox_mapping SET status = 'active', source_config_override = $2::jsonb WHERE id = $1`, [
    MAPPING,
    JSON.stringify(RECENT),
  ]);
  await sql(`DELETE FROM path_lifecycle WHERE mapping_id = $1`, [MAPPING]);
  await sql(`DELETE FROM migration_status WHERE mapping_id = $1`, [MAPPING]);
  for (const domain of ['email', 'contact']) {
    await sql(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1,$2,$3,'active',now())`,
      [TENANT, MAPPING, domain],
    );
    await sql(
      `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at) VALUES ($1,$2,$3,'completed',now())`,
      [TENANT, MAPPING, domain],
    );
  }
});

describe('End, Keep copying and Finish', () => {
  it.each([
    ['end', 'email', ''],
    ['end', 'email', '?force=true'],
    ['end', 'contact', ''],
    ['keep', 'email', ''],
    ['keep', 'contact', ''],
  ] as const)('refuses to %s %s%s, in both languages, and writes nothing', async (ending, domain, query) => {
    const res = await request(app).post(`/api/migrations/${MAPPING}/domains/${domain}/${ending}${query}`).send();
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: `${ending}_refused`,
      refused: 'recent_only',
      message: A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED.en,
      messageNl: A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED.nl,
    });
    expect((await migration())?.status).toBe('active');
    expect(await phases()).toEqual(['contact active', 'email active']);
  });

  it.each(['', '?force=true'])('refuses to finish the whole migration%s', async (query) => {
    const res = await request(app).post(`/api/migrations/${MAPPING}/finish${query}`).send({});
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'finish_refused',
      message: `${A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED.en} Nothing was changed.`,
      messageNl: A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED.nl,
      code: 'recent_only',
    });
    expect((await migration())?.status).toBe('active');
  });

  it('offers neither press on the page that has them', async () => {
    const detail = await request(app).get(`/api/migrations/${MAPPING}`);
    expect(detail.body.endingChoices.map((c: { domain: string; offers: string[] }) => [c.domain, c.offers])).toEqual([
      ['email', []],
      ['contact', []],
    ]);
  });
});

describe('the progress read', () => {
  it('says which migration copies only the last 90 days, so no page says it is ready to switch', async () => {
    expect(await progress()).toEqual({
      [MAPPING]: { check: 'passed', recentOnly: true },
      [OTHER]: { check: 'passed', recentOnly: undefined },
    });
  });
});

describe('its report', () => {
  const report = async () =>
    (await request(app).get(`/api/migrations/${MAPPING}/completion-report`)).body as {
      report: { verdict: string; domains: Array<{ domain: string; itemsSynced: number; itemsLeftBehind?: number }> };
      markdown: string;
    };

  it('says it holds only the last 90 days, never that it is complete; and once it copies all, what did not come', async () => {
    try {
      for (const [status, key] of [
        ['copied', 'k1'],
        ['copied', 'k2'],
        ['left_behind', 'k3'],
      ]) {
        await sql(
          `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
           VALUES ($1, $2, 'email', 'INBOX', $3, $3, $4)`,
          [TENANT, MAPPING, key, status],
        );
      }
      const recent = await report();
      expect(recent.report.verdict).toBe('last_90_days_only');
      expect(recent.markdown).toContain('This migration copies only the last 90 days');

      await sql(`UPDATE mailbox_mapping SET source_config_override = '{"userId":"42"}'::jsonb WHERE id = $1`, [MAPPING]);
      const whole = await report();
      expect(whole.report.verdict).toBe('complete_with_items_not_copied');
      expect(whole.report.domains.find((d) => d.domain === 'email')).toMatchObject({ itemsSynced: 2, itemsLeftBehind: 1 });
    } finally {
      await sql(`DELETE FROM item WHERE mapping_id = $1`, [MAPPING]);
    }
  });
});

describe('Copy everything', () => {
  it('opens the first copy of what the window applied to again, and not of what was copied whole', async () => {
    const res = await copyEverything();
    expect(res.status).toBe(200);
    expect((await migration())?.override).toEqual({ userId: '42' });
    expect(await firstCopies()).toEqual(['contact completed copied once', 'email in_progress still copying']);
    // And the doors are open again: they are its owner's to press.
    const ended = await request(app).post(`/api/migrations/${MAPPING}/domains/contact/end`).send();
    expect(ended.body).toMatchObject({ changed: true, to: 'done' });
  });

  // 2026-12-23: the steps said *The check: Done* and *Finish: Needs you* of a
  // check that had compared 90 days with 90 days.
  it('takes back the check, the counts of the window and the mail, and of no other migration', async () => {
    expect(await told()).toEqual(['Robin was told', 'Sam was told']);
    expect((await copyEverything()).status).toBe(200);

    expect(await progress()).toEqual({
      [MAPPING]: { check: 'not_run', recentOnly: undefined },
      [OTHER]: { check: 'passed', recentOnly: undefined },
    });
    expect((await request(app).get(`/api/migrations/${MAPPING}/verify/report`)).body).toEqual({ state: 'never-run' });
    // Contacts were counted whole; the mail's 1,200 were of the last 90 days.
    expect(await counted(MAPPING)).toEqual(['contact']);
    expect(await counted(OTHER)).toEqual(['contact', 'email']);
    expect(await told()).toEqual(['Robin is still to be told', 'Sam was told']);
  });

  it('asks for a new count of the whole, which joins none begun before the press', async () => {
    const res = await copyEverything();
    expect(res.status).toBe(200);
    // No data types named: the job counts the migration's own (`resolveDiscoveryJob`).
    expect(enqueued.map((e) => [e.taskId, e.payload])).toEqual([
      ['run-discovery', { tenantId: TENANT, mappingId: MAPPING }],
    ]);
    expect(enqueued[0]!.options).toMatchObject({
      serializeBy: MAPPING,
      idempotency: { key: `discovery:${MAPPING}:${res.body.updatedAt}:its-own` },
    });
  });

  it('stands where no count can be asked for: the queue is down, or an operator hold is open', async () => {
    queueDown = true;
    expect((await copyEverything()).status).toBe(200);
    expect((await migration())?.override).toEqual({ userId: '42' });
    expect(await counted(MAPPING)).toEqual(['contact']);

    queueDown = false;
    await sql(`UPDATE mailbox_mapping SET source_config_override = $2::jsonb WHERE id = $1`, [MAPPING, JSON.stringify(RECENT)]);
    await sql(`INSERT INTO platform_pause (message, started_by) VALUES ('Updating.', 'operator-sub')`);
    expect((await copyEverything()).status).toBe(200);
    expect((await migration())?.override).toEqual({ userId: '42' });
    expect(enqueued).toEqual([]);
  });

  it('is refused on a finished migration, in both languages, and writes nothing', async () => {
    await sql(`UPDATE mailbox_mapping SET status = 'done' WHERE id = $1`, [MAPPING]);
    const res = await copyEverything();
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'lifecycle_refused',
      message: A_FINISHED_MIGRATION_COPIES_NOTHING_MORE.en,
      messageNl: A_FINISHED_MIGRATION_COPIES_NOTHING_MORE.nl,
      code: 'finished',
      from: 'done',
    });
    expect((await migration())?.override).toEqual(RECENT);
    expect(await firstCopies()).toEqual(['contact completed copied once', 'email completed copied once']);
    expect(await counted(MAPPING)).toEqual(['contact', 'email']);
    expect((await progress())[MAPPING]).toEqual({ check: 'passed', recentOnly: true });
    expect(await told()).toEqual(['Robin was told', 'Sam was told']);
    expect(enqueued).toEqual([]);
  });

  it('changes nothing for a migration that already copies everything, finished or not', async () => {
    await sql(`UPDATE mailbox_mapping SET source_config_override = '{"userId":"42"}'::jsonb WHERE id = $1`, [MAPPING]);
    for (const status of ['active', 'done']) {
      await sql(`UPDATE mailbox_mapping SET status = $2 WHERE id = $1`, [MAPPING, status]);
      expect((await copyEverything()).status).toBe(200);
      expect(await firstCopies()).toEqual(['contact completed copied once', 'email completed copied once']);
      expect(await counted(MAPPING)).toEqual(['contact', 'email']);
      expect((await progress())[MAPPING]).toEqual({ check: 'passed', recentOnly: undefined });
      expect(await told()).toEqual(['Robin was told', 'Sam was told']);
    }
    expect(enqueued).toEqual([]);
  });
});
