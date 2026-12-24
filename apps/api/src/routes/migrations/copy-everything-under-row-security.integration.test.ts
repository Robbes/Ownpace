// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * COPY EVERYTHING, ON A REAL POSTGRES, AS THE API'S OWN ROLE (workplan 0170
 * §5.3; 2026-12-23).
 *
 * What the press takes back of the last 90 days lies in five tables of both
 * chains (`copy-everything.ts`), and `app_user` writes each of them under row
 * security. Three things that only the database can say:
 *
 *  1. all of it goes, and nothing of the organisation's other migration does.
 *     Who pressed it is in the audit log (0137 T4), once;
 *  2. it is one transaction with the setting: where one of the writes is
 *     refused, the migration still copies the last 90 days, and its check, its
 *     counts and what its person was told still stand. A migration that copied
 *     everything beside a check of 90 days is what this exists against;
 *  3. somebody else's change of the same migration, made at the same moment,
 *     is not written over. The settings are one value in one column, and the
 *     press lays its own over what it read;
 *  4. it does not wait for the copying. Every item a pass records refers to the
 *     migration's row, and the database holds that row against its going until
 *     the item is kept. A press changes the row and leaves its key alone.
 *
 * What each page then reads of it is `a-90-day-migration-at-the-doors.unit.test.ts`.
 */

process.env.JWT_SECRET = 'test-secret-for-copy-everything';

import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';

const enqueued = vi.hoisted(() => {
  // The API refuses to make its producer without a jobs URL (__testing__/a-queue-stand-in.ts).
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
  return [] as string[];
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) => {
  const { aQueueStandIn, aRunId } = await import('../../__testing__/a-queue-stand-in.ts');
  return aQueueStandIn(await importOriginal(), (taskId, payload) => {
    enqueued.push(`${taskId} ${String(payload.mappingId)}`);
    return aRunId(enqueued.length);
  });
});

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}
const asAppUser = new URL(PG_CONNECTION_STRING);
asAppUser.username = 'app_user';
asAppUser.password = 'app_password';
process.env.APP_DATABASE_URL = asAppUser.toString();

const app = (await import('../../index.ts')).default;
const { seedMembership } = await import('../../__tests__/seed-membership.ts');

// UUID family 0170d801-…, unused elsewhere in the repo.
const P = '0170d801-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const CONN = `${P}11`;
const BOX = `${P}21`;
const MAPPING = `${P}31`;
/** As far, over everything, and somebody else's. */
const OTHER = `${P}32`;
const PERSON: Readonly<Record<string, string>> = { [MAPPING]: `${P}41`, [OTHER]: `${P}42` };

const RECENT = { userId: '42', recentOnly: { days: 90, anchor: '2026-11-24T10:00:00.000Z' } };

const token = jwt.sign(
  { sub: `user-${TENANT}`, tenantId: TENANT, role: 'owner', email: 'owner@example.invalid' },
  process.env.JWT_SECRET,
);

describe('Copy everything, as app_user on a real Postgres', () => {
  let owner: Pool;

  beforeAll(async () => {
    owner = new Pool({ connectionString: PG_CONNECTION_STRING });
    await owner.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'Example family', 'active')`, [TENANT]);
    await seedMembership(owner, TENANT, `user-${TENANT}`, 'owner');
    await owner.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1, $2, 'source', 'imap', 'i', '{}', 'connected')`,
      [CONN, TENANT],
    );
    await owner.query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1, $2, $3, 'user', 'pat@example.invalid')`,
      [BOX, TENANT, CONN],
    );
    for (const id of [MAPPING, OTHER]) {
      await owner.query(
        `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, target_folder_prefix) VALUES ($1, $2, $3, 'active', $4)`,
        [id, TENANT, BOX, id === OTHER ? 'Elsewhere' : null],
      );
      await owner.query('INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, $3)', [PERSON[id], TENANT, id]);
      await owner.query('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1, $2, $3)', [
        id,
        PERSON[id],
        TENANT,
      ]);
    }
  });

  afterAll(async () => {
    await owner.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
    await owner.end();
  });

  /** Both in, counted, checked, and their person told. */
  beforeEach(async () => {
    enqueued.length = 0;
    await owner.query('UPDATE mailbox_mapping SET source_config_override = $2::jsonb WHERE id = $1', [
      MAPPING,
      JSON.stringify(RECENT),
    ]);
    await owner.query('UPDATE person SET first_copy_announced_at = now() WHERE tenant_id = $1', [TENANT]);
    for (const table of ['migration_status', 'migration_discovery', 'verification_run', 'audit_log']) {
      await owner.query(`DELETE FROM ${table} WHERE tenant_id = $1`, [TENANT]);
    }
    for (const id of [MAPPING, OTHER]) {
      for (const domain of ['email', 'contact']) {
        await owner.query(
          `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at) VALUES ($1, $2, $3, 'completed', now())`,
          [TENANT, id, domain],
        );
        await owner.query(
          `INSERT INTO migration_discovery (tenant_id, mapping_id, domain, collections, items) VALUES ($1, $2, $3, 1, 1200)`,
          [TENANT, id, domain],
        );
      }
      await owner.query(
        `INSERT INTO verification_run (tenant_id, mapping_id, state, finished_at, report) VALUES ($1, $2, 'done', now(), $3::jsonb)`,
        [TENANT, id, JSON.stringify({ [id]: { canProceedToCutover: true } })],
      );
    }
  });

  const press = () =>
    supertest(app).put(`/api/migrations/${MAPPING}`).set('Authorization', `Bearer ${token}`).send({ recentOnly: false });

  /** What is still said of a migration. */
  const saidOf = async (id: string) => {
    const one = async (text: string) => (await owner.query(text, [id])).rows[0] as Record<string, unknown>;
    return {
      ...(await one(`SELECT source_config_override -> 'recentOnly' IS NOT NULL AS "recentOnly" FROM mailbox_mapping WHERE id = $1`)),
      ...(await one(
        `SELECT string_agg(domain, ' ' ORDER BY domain) FILTER (WHERE completed_at IS NOT NULL) AS "copiedOnce" FROM migration_status WHERE mapping_id = $1`,
      )),
      ...(await one(`SELECT string_agg(domain, ' ' ORDER BY domain) AS counted FROM migration_discovery WHERE mapping_id = $1`)),
      ...(await one(`SELECT count(*)::int AS checks FROM verification_run WHERE mapping_id = $1`)),
      ...(await one(
        `SELECT first_copy_announced_at IS NOT NULL AS told FROM person JOIN person_migration ON person.id = person_id WHERE mapping_id = $1`,
      )),
    };
  };
  const WHOLE = { copiedOnce: 'contact email', counted: 'contact email', checks: 1, told: true };
  const recorded = async () =>
    (await owner.query('SELECT actor, action, detail FROM audit_log WHERE tenant_id = $1', [TENANT])).rows as unknown[];

  it('takes back what was said of the 90 days, and nothing of the other migration', async () => {
    expect(await saidOf(MAPPING)).toEqual({ recentOnly: true, ...WHOLE });
    const res = await press();
    expect(res.status, JSON.stringify(res.body)).toBe(200);

    expect(await saidOf(MAPPING)).toEqual({
      recentOnly: false,
      copiedOnce: 'contact',
      counted: 'contact',
      checks: 0,
      told: false,
    });
    expect(await saidOf(OTHER)).toMatchObject(WHOLE);
    expect(enqueued).toEqual([`run-discovery ${MAPPING}`]);

    const once = [{ actor: `user-${TENANT}`, action: 'mapping.revised', detail: { mappingId: MAPPING, changed: ['recentOnly'] } }];
    expect(await recorded()).toEqual(once);
    // Pressed again it copies everything already: nothing changed, and nobody changed it.
    expect((await press()).status).toBe(200);
    expect(await recorded()).toEqual(once);
  });

  it('waits for somebody else’s change of the same migration, and keeps it', async () => {
    const other = await owner.connect();
    try {
      await other.query('BEGIN');
      await other.query(
        `UPDATE mailbox_mapping SET source_config_override = source_config_override || '{"calendars":{"copyNotOwned":"all"}}'::jsonb WHERE id = $1`,
        [MAPPING],
      );
      const pressed = press().then((res) => res.status);
      await vi.waitFor(async () => {
        const { rows } = await owner.query(
          `SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE usename = 'app_user' AND wait_event_type = 'Lock' AND datname = current_database()`,
        );
        expect(rows[0]).toEqual({ waiting: 1 });
      }, 10_000);
      await other.query('COMMIT');
      expect(await pressed).toBe(200);
    } finally {
      other.release();
    }
    const { rows } = await owner.query('SELECT source_config_override AS settings FROM mailbox_mapping WHERE id = $1', [MAPPING]);
    expect(rows[0]).toEqual({ settings: { userId: RECENT.userId, calendars: { copyNotOwned: 'all' } } });
    // And the record says what this press changed, not what the other did.
    expect(await recorded()).toMatchObject([{ detail: { changed: ['recentOnly'] } }]);
  });

  it('does not wait for a pass that is recording an item', async () => {
    const pass = await owner.connect();
    try {
      await pass.query('BEGIN');
      await pass.query(
        `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
         VALUES ($1, $2, 'contact', 'Contacts', 'an-item-being-copied', 'an-item-being-copied', 'copied')`,
        [TENANT, MAPPING],
      );
      // The limit is the case: a press that waited would wait until the pass is done.
      expect((await press().timeout({ response: 5_000 })).status).toBe(200);
    } finally {
      await pass.query('ROLLBACK');
      pass.release();
    }
    expect(await recorded()).toMatchObject([{ detail: { changed: ['recentOnly'] } }]);
  });

  it('is one transaction: a write that is refused leaves the migration as it was', async () => {
    await owner.query(`CREATE OR REPLACE FUNCTION refuse_0170_person() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'the last of the writes is refused'; END $$`);
    await owner.query(`CREATE TRIGGER refuse_0170_person BEFORE UPDATE ON person
      FOR EACH ROW WHEN (NEW.id = '${PERSON[MAPPING]}') EXECUTE FUNCTION refuse_0170_person()`);
    try {
      expect((await press()).status).toBe(500);
      expect(await saidOf(MAPPING)).toEqual({ recentOnly: true, ...WHOLE });
      expect(await recorded()).toEqual([]);
      expect(enqueued).toEqual([]);
    } finally {
      await owner.query('DROP TRIGGER IF EXISTS refuse_0170_person ON person');
      await owner.query('DROP FUNCTION IF EXISTS refuse_0170_person()');
    }
  });
});
