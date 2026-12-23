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
 * Its report says what it holds, never *complete*. And what *Copy everything*
 * does to a data type whose window was in: its first copy is open again. It
 * kept its completed pass, so the page said it was kept in step, and could be
 * switched over, while nothing older had been copied yet.
 *
 * The real routes over a real in-process ledger, both chains.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED } from '@openmig/shared';

// UUID family 0170d800-…, unused elsewhere in the repo.
const TENANT = '0170d800-e29b-41d4-a716-446655440001';
const CONN = '0170d800-e29b-41d4-a716-446655440011';
const BOX = '0170d800-e29b-41d4-a716-446655440021';
const MAPPING = '0170d800-e29b-41d4-a716-446655440031';

let driver: LedgerDriver;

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
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [
    MAPPING,
    TENANT,
    BOX,
  ]);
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

/** Running, its window and its contacts both in: as complete as such a migration gets. */
beforeEach(async () => {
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
    const res = await request(app).put(`/api/migrations/${MAPPING}`).send({ recentOnly: false });
    expect(res.status).toBe(200);
    expect((await migration())?.override).toEqual({ userId: '42' });
    expect(await firstCopies()).toEqual(['contact completed copied once', 'email in_progress still copying']);
    // And the doors are open again: they are its owner's to press.
    const ended = await request(app).post(`/api/migrations/${MAPPING}/domains/contact/end`).send();
    expect(ended.body).toMatchObject({ changed: true, to: 'done' });
  });

  it('changes nothing for a migration that already copies everything', async () => {
    await sql(`UPDATE mailbox_mapping SET source_config_override = '{"userId":"42"}'::jsonb WHERE id = $1`, [MAPPING]);
    const res = await request(app).put(`/api/migrations/${MAPPING}`).send({ recentOnly: false });
    expect(res.status).toBe(200);
    expect(await firstCopies()).toEqual(['contact completed copied once', 'email completed copied once']);
  });
});
