// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE AUDIT LOG ONLY GROWS, AND A RECEIPT STAYS AS IT WAS WRITTEN, ON A REAL
 * POSTGRES (0006 §AF, questions 11 and 6; ledger 0077 and managed 0074).
 *
 * Both are a matter of rights, and rights belong to whoever logged in. PGlite
 * has one login and takes a role inside its session, so the unit tests
 * (`offboarding-under-rls`, `offboarding`) hold what a role may do once taken.
 * Here each of the three asks over the connection the service gives it: the
 * API's own login, `app_user` with its password; the purge's, `ownpace_system`;
 * and the owner of the database, whom no right stops.
 *
 * - The API adds to the audit log, and changes, removes and empties nothing
 *   in it.
 * - On a receipt of an erasure asked for, the API writes when it was withdrawn,
 *   which a reopen does, and no other column.
 * - A receipt the purge completed is written by nobody again, the purge and the
 *   owner included.
 *
 * TEST_DATABASE_URL (Testcontainers under `pnpm test:integration`, or
 * `scripts/local-pg.sh`). UUID family 0006af11-….
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool, type PoolClient } from 'pg';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { PgLedger, withTenant } from '@openmig/ledger';
import type { PgDatabase } from '@openmig/ledger/db';
import type { TenantId } from '@openmig/shared';
import { closeTenant, purgeTenant, reopenTenant, tenantRef } from './offboarding.ts';
import { asAppUser, asSystemRole } from '../../testing/src/managed-job.ts';

const OWNER_URL = process.env.TEST_DATABASE_URL;
if (!OWNER_URL) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

/** One organisation stays open and keeps a log, one closes and reopens, one is erased. */
const LOGS = '0006af11-e29b-41d4-a716-446655440001';
const REOPENS = '0006af11-e29b-41d4-a716-446655440002';
const ERASED = '0006af11-e29b-41d4-a716-446655440003';
const ALL = [LOGS, REOPENS, ERASED];

const INSUFFICIENT_PRIVILEGE = '42501';
const CHECK_VIOLATION = '23514';

let owner: Pool;
let app: Pool;
let system: Pool;

/** How the database answered a statement in the organisation's own transaction: its code when it refused. */
async function answerTo(pool: Pool, tenantId: string, statement: string): Promise<{ code: string; message: string } | 'taken'> {
  const client: PoolClient = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.current_tenant', $1, true)", [tenantId]);
    try {
      await client.query(statement);
      return 'taken';
    } catch (err) {
      const { code, message } = err as { code?: string; message: string };
      return { code: code ?? 'no code', message };
    }
  } finally {
    // What was taken is put back: only what the product writes is kept here.
    await client.query('ROLLBACK').catch(() => undefined);
    client.release();
  }
}

const receiptOf = async (tenantId: string): Promise<Record<string, unknown>[]> =>
  (await owner.query<Record<string, unknown>>('SELECT * FROM erasure_record WHERE tenant_ref = $1', [tenantRef(tenantId)])).rows;

async function forget(): Promise<void> {
  await owner.query('DELETE FROM erasure_record WHERE tenant_ref = ANY($1::text[])', [ALL.map(tenantRef)]);
  await owner.query('DELETE FROM tenant WHERE id = ANY($1::uuid[])', [ALL]);
}

beforeAll(async () => {
  owner = new Pool({ connectionString: OWNER_URL });
  app = new Pool({ connectionString: asAppUser(OWNER_URL) });
  system = new Pool({ connectionString: asSystemRole(OWNER_URL) });
  await forget();
  await owner.query(
    `INSERT INTO tenant (id, name) VALUES ($1, 'Keeps a log'), ($2, 'Closes and reopens'), ($3, 'Is erased')`,
    ALL,
  );
});

afterAll(async () => {
  await forget();
  await Promise.all([owner.end(), app.end(), system.end()]);
});

describe('the audit log, over the API’s own connection', () => {
  it('takes a row, and lets nobody change it, remove it or empty the table', async () => {
    expect((await app.query<{ who: string }>('SELECT current_user AS who')).rows).toEqual([{ who: 'app_user' }]);
    const written = { actor: 'somebody', action: 'probe.written', entity: 'probe', detail: { n: 1 } };
    await withTenant(app, LOGS, (db) => new PgLedger(db).recordAuditEvent(LOGS as TenantId, written));

    for (const statement of [
      `UPDATE audit_log SET action = 'probe.changed' WHERE tenant_id = '${LOGS}'`,
      `UPDATE audit_log SET actor = 'somebody else' WHERE tenant_id = '${LOGS}'`,
      `DELETE FROM audit_log WHERE tenant_id = '${LOGS}'`,
      'TRUNCATE audit_log',
    ]) {
      expect(await answerTo(app, LOGS, statement), statement).toMatchObject({ code: INSUFFICIENT_PRIVILEGE });
    }

    const kept = await owner.query('SELECT actor, action, entity, detail FROM audit_log WHERE tenant_id = $1', [LOGS]);
    expect(kept.rows).toEqual([written]);
  });
});

describe('the receipt of an erasure', () => {
  it('takes from the API when the request was withdrawn, which a reopen writes, and nothing else', async () => {
    const asked = new Date('2026-12-20T09:00:00.000Z');
    const reopened = new Date('2026-12-21T09:00:00.000Z');
    await withTenant(app, REOPENS, (db) => closeTenant(db, REOPENS, 30, 'the-owner', asked));
    const [before] = await receiptOf(REOPENS);
    expect(before).toMatchObject({ requested_at: asked, window_days: 30, withdrawn_at: null, purged_at: null });

    // Each column by itself, written with the value it has: only the right to write it is asked.
    const taken: string[] = [];
    for (const column of Object.keys(before!)) {
      const answer = await answerTo(app, REOPENS, `UPDATE erasure_record SET "${column}" = "${column}" WHERE tenant_ref = '${tenantRef(REOPENS)}'`);
      if (answer === 'taken') taken.push(column);
      else expect(answer.code, column).toBe(INSUFFICIENT_PRIVILEGE);
    }
    expect(taken).toEqual(['withdrawn_at']);
    expect(await answerTo(app, REOPENS, `DELETE FROM erasure_record WHERE tenant_ref = '${tenantRef(REOPENS)}'`)).toMatchObject({
      code: INSUFFICIENT_PRIVILEGE,
    });

    await withTenant(app, REOPENS, (db) => reopenTenant(db, REOPENS, reopened));
    expect(await receiptOf(REOPENS)).toEqual([{ ...before, withdrawn_at: reopened }]);
  });

  it('completed by the purge, is written by nobody again: not the API, not the purge, not the owner', async () => {
    const asked = new Date('2026-12-20T09:00:00.000Z');
    const erased = new Date('2026-12-20T09:05:00.000Z');
    await withTenant(app, ERASED, (db) => closeTenant(db, ERASED, 0, 'the-owner', asked));
    // As the purge job does it (`managed-purge-closed.ts`), in one transaction as the system role.
    await drizzle(system).transaction(async (tx) => {
      await tx.execute(sql`UPDATE tenant SET status = 'deleting' WHERE id = ${ERASED}::uuid`);
      await purgeTenant(tx as unknown as PgDatabase, ERASED, erased);
    });

    const completed = await receiptOf(ERASED);
    expect(completed).toHaveLength(1);
    expect(completed[0]).toMatchObject({ purged_at: erased, window_days: 0, withdrawn_at: null });
    expect(completed[0]!.purged_counts).toMatchObject({ tenant: 1 });

    const here = `WHERE tenant_ref = '${tenantRef(ERASED)}'`;
    for (const [who, pool, statement] of [
      // Each has the right to write the column it tries: what refuses it is that the receipt is complete.
      ['the API', app, `UPDATE erasure_record SET withdrawn_at = now() ${here}`],
      ['the purge', system, `UPDATE erasure_record SET purged_counts = '{}'::jsonb ${here}`],
      ['the purge', system, `UPDATE erasure_record SET purged_at = NULL ${here}`],
      ['the owner', owner, `UPDATE erasure_record SET window_days = 90 ${here}`],
      ['the owner', owner, `UPDATE erasure_record SET purged_at = NULL ${here}`],
    ] as const) {
      expect(await answerTo(pool, ERASED, statement), `${who}: ${statement}`).toEqual({
        code: CHECK_VIOLATION,
        message: expect.stringContaining('is kept as it was written') as string,
      });
    }
    expect(await receiptOf(ERASED)).toEqual(completed);
  });
});
