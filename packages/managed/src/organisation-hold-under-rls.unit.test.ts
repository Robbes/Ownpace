// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A HOLD ON ONE ORGANISATION, DECIDED BY THE DATABASE (workplan 0143 T2d;
 * managed migration 0075).
 *
 * A hold stops one organisation's migrations and puts a sentence on its
 * members' screens. On PGlite with both chains, as the real `app_user` (an
 * owner's connection is exempt from row security and proves nothing):
 *
 *  - **only an appointed operator begins or lifts one**, in the organisation's
 *    own scope and in their own name: an owner of the held organisation, who
 *    is in that scope with every press they make, begins and lifts nothing;
 *  - **the organisation reads its own open hold** and no other's, and not the
 *    ones that have ended, which are an operator's to read;
 *  - at most one is open per organisation, and a second says so rather than
 *    lose the operator's sentence without a word;
 *  - **a hold is written twice and only so**: it begins and it ends. What it
 *    said, since when and by whom cannot be changed, an ended one cannot be
 *    ended again or opened, and none is deleted by the request path;
 *  - when it began reaches the reader as a time every browser reads;
 *  - `support_tenants` serves it, to an operator.
 *
 * UUID family 0143d204-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { sql } from 'drizzle-orm';
import { pgliteDriver, runMigrations, withSubject, withTenant } from '@openmig/ledger';
import type { LedgerDriver, PgDatabase } from '@openmig/ledger';
import { runManagedMigrations } from './migrate-managed.ts';
import {
  heldOrganisations,
  holdOrganisation,
  liftOrganisationHold,
  readOrganisationHold,
} from './organisation-hold.ts';

const TENANT_A = '0143d204-e29b-41d4-a716-446655440001';
const TENANT_B = '0143d204-e29b-41d4-a716-446655440002';
const OPERATOR = 'operator-subject-0143-t2d';
const SECOND_OPERATOR = 'second-operator-subject-0143-t2d';
const OWNER = 'owner-of-the-held-organisation-0143-t2d';
const SENTENCE = 'Your calendar was read wrongly. We are repairing it; nothing you have is lost.';

let driver: LedgerDriver;

/** One statement as the owner, past row security: the witness. */
async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as T[];
  } finally {
    conn.release();
  }
}

/**
 * A statement in one organisation's own scope, as `app_user`, acting as `user`,
 * rolled back whatever it did: the error it met, or how many rows it touched
 * (every write below says RETURNING).
 */
async function asTenant(tenant: string, user: string, text: string, params: unknown[] = []): Promise<Error | number> {
  const conn = await driver.acquire();
  try {
    await conn.query('BEGIN');
    await conn.query('SET LOCAL ROLE app_user');
    await conn.query(`SELECT set_config('app.current_tenant', $1, true)`, [tenant]);
    await conn.query(`SELECT set_config('app.current_user', $1, true)`, [user]);
    try {
      return (await conn.query(text, params)).rows.length;
    } catch (e) {
      return e as Error;
    }
  } finally {
    await conn.query('ROLLBACK');
    conn.release();
  }
}

/** In one organisation's scope, acting as this subject, as the doors do. */
const actingAs = <T,>(user: string, tenant: string, fn: (db: PgDatabase) => Promise<T>) =>
  withTenant(driver, tenant, async (db) => {
    await db.execute(sql`SELECT set_config('app.current_user', ${user}, true)`);
    return fn(db);
  });

const hold = (tenant: string, message?: string, by = OPERATOR) =>
  actingAs(by, tenant, (db) => holdOrganisation(db, tenant, { by, ...(message !== undefined ? { message } : {}) }));
const lift = (tenant: string, by = OPERATOR) => actingAs(by, tenant, (db) => liftOrganisationHold(db, tenant, by));
const read = (tenant: string, user = OWNER) => actingAs(user, tenant, (db) => readOrganisationHold(db, tenant));

const kept = (tenant: string) =>
  q<{ message: string | null; started_by: string; ended_by: string | null; ended: boolean }>(
    `SELECT message, started_by, ended_by, ended_at IS NOT NULL AS ended
       FROM organisation_hold WHERE tenant_id = $1 ORDER BY started_at, ended_at NULLS LAST`,
    [tenant],
  );

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await q(`INSERT INTO platform_operator (user_id, email) VALUES ($1, 'one@example.com'), ($2, 'two@example.com')`, [
    OPERATOR,
    SECOND_OPERATOR,
  ]);
  await q(`INSERT INTO tenant (id, name, status) VALUES ($1, 'A', 'active'), ($2, 'B', 'active')`, [TENANT_A, TENANT_B]);
  await q(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES ($1, $2, 'owner@example.com', 'owner', 'active')`,
    [TENANT_A, OWNER],
  );
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  await q('DELETE FROM organisation_hold');
});

describe('beginning one', () => {
  it('an operator does, in their own name, and their sentence is kept as they typed it', async () => {
    const begun = await hold(TENANT_A, `  ${SENTENCE}  `);
    expect(begun?.message).toBe(SENTENCE);
    expect(await kept(TENANT_A)).toEqual([
      { message: SENTENCE, started_by: OPERATOR, ended_by: null, ended: false },
    ]);
  });

  it('without a sentence it is a hold all the same, and says it has none', async () => {
    for (const typed of [undefined, '', '   ']) {
      await q('DELETE FROM organisation_hold');
      const begun = await hold(TENANT_A, typed);
      expect(begun, JSON.stringify(typed)).not.toBeNull();
      expect(begun, JSON.stringify(typed)).not.toHaveProperty('message');
      expect((await kept(TENANT_A))[0]?.message).toBeNull();
    }
  });

  it('cuts a sentence that is a page', async () => {
    expect((await hold(TENANT_A, 'x'.repeat(600)))?.message).toBe('x'.repeat(500));
  });

  it('the owner of the organisation cannot, and neither can anybody else who is no operator', async () => {
    const insert = `INSERT INTO organisation_hold (tenant_id, started_by) VALUES ($1, $2) RETURNING id`;
    for (const user of [OWNER, '', 'nobody-we-know']) {
      const outcome = await asTenant(TENANT_A, user, insert, [TENANT_A, user]);
      expect(String(outcome), JSON.stringify(user)).toMatch(/row-level security policy/);
    }
    // The same statement, by an operator, is a hold: what refuses above is who asked.
    expect(await asTenant(TENANT_A, OPERATOR, insert, [TENANT_A, OPERATOR])).toBe(1);
  });

  it('an operator cannot in somebody else’s name, or for an organisation they are not acting in', async () => {
    const insert = `INSERT INTO organisation_hold (tenant_id, started_by) VALUES ($1, $2) RETURNING id`;
    expect(String(await asTenant(TENANT_A, OPERATOR, insert, [TENANT_A, SECOND_OPERATOR]))).toMatch(
      /row-level security policy/,
    );
    expect(String(await asTenant(TENANT_B, OPERATOR, insert, [TENANT_A, OPERATOR]))).toMatch(/row-level security policy/);
  });

  it('it begins as one that is on: no operator writes down one that ended already', async () => {
    const ended = `INSERT INTO organisation_hold (tenant_id, started_by, ended_at, ended_by) VALUES ($1, $2, now(), $2) RETURNING id`;
    expect(String(await asTenant(TENANT_A, OPERATOR, ended, [TENANT_A, OPERATOR]))).toMatch(/row-level security policy/);
  });

  it('a second while one is open is none, and the first keeps its sentence', async () => {
    await hold(TENANT_A, SENTENCE);
    expect(await hold(TENANT_A, 'Another sentence', SECOND_OPERATOR)).toBeNull();
    expect(await kept(TENANT_A)).toEqual([
      { message: SENTENCE, started_by: OPERATOR, ended_by: null, ended: false },
    ]);
  });

  it('two organisations are held apart', async () => {
    await hold(TENANT_A, 'For A');
    await hold(TENANT_B, 'For B');
    await lift(TENANT_A);
    expect(await read(TENANT_A)).toBeNull();
    expect((await read(TENANT_B))?.message).toBe('For B');
  });
});

describe('reading one', () => {
  it('the organisation reads its own, with the sentence and since when', async () => {
    const before = Date.now();
    await hold(TENANT_A, SENTENCE);
    const seen = await read(TENANT_A);
    expect(seen?.message).toBe(SENTENCE);
    // The `date-time` the API description promises, which every browser reads:
    // not PostgreSQL's own way of writing one, with a space and a bare `+00`.
    expect(seen?.startedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(Math.abs(new Date(seen!.startedAt).getTime() - before)).toBeLessThan(60_000);
  });

  it('nobody of another organisation reads it, asked for by its id or not', async () => {
    await hold(TENANT_A, SENTENCE);
    expect(await actingAs('somebody-of-b', TENANT_B, (db) => readOrganisationHold(db, TENANT_A))).toBeNull();
    expect(await asTenant(TENANT_B, 'somebody-of-b', `SELECT id FROM organisation_hold`)).toBe(0);
    // Outside any organisation, as somebody signed in who is no operator.
    const outside = await withSubject(driver, OWNER, (db) => heldOrganisations(db));
    expect([...outside]).toEqual([]);
  });

  it('the holds that have ended are an operator’s to read, not the organisation’s', async () => {
    await hold(TENANT_A, SENTENCE);
    await lift(TENANT_A);
    expect(await read(TENANT_A)).toBeNull();
    expect(await asTenant(TENANT_A, OWNER, `SELECT id FROM organisation_hold`)).toBe(0);
    expect(await asTenant(TENANT_A, OPERATOR, `SELECT id FROM organisation_hold`)).toBe(1);
  });

  it('says which organisations are held, and only those', async () => {
    await hold(TENANT_A, SENTENCE);
    await hold(TENANT_B);
    await lift(TENANT_B);
    expect([...(await withSubject(driver, OPERATOR, (db) => heldOrganisations(db)))]).toEqual([TENANT_A]);
  });
});

describe('lifting one', () => {
  it('an operator does, another one than began it too, and the row keeps who and when', async () => {
    await hold(TENANT_A, SENTENCE);
    expect((await lift(TENANT_A, SECOND_OPERATOR))?.message).toBe(SENTENCE);
    expect(await kept(TENANT_A)).toEqual([
      { message: SENTENCE, started_by: OPERATOR, ended_by: SECOND_OPERATOR, ended: true },
    ]);
  });

  it('with none open there is nothing to lift, and the organisation can be held again', async () => {
    expect(await lift(TENANT_A)).toBeNull();
    await hold(TENANT_A, 'First');
    await lift(TENANT_A);
    expect(await lift(TENANT_A)).toBeNull();
    expect((await hold(TENANT_A, 'Second'))?.message).toBe('Second');
    expect((await kept(TENANT_A)).map((row) => row.ended)).toEqual([true, false]);
  });

  it('the owner of the organisation cannot, and the hold stands', async () => {
    await hold(TENANT_A, SENTENCE);
    const end = `UPDATE organisation_hold SET ended_at = now(), ended_by = $2 WHERE tenant_id = $1 RETURNING id`;
    expect(await asTenant(TENANT_A, OWNER, end, [TENANT_A, OWNER])).toBe(0);
    expect(await asTenant(TENANT_A, OWNER, end, [TENANT_A, OPERATOR])).toBe(0);
    // An operator acting in another organisation lifts nothing here either.
    expect(await asTenant(TENANT_B, OPERATOR, end, [TENANT_A, OPERATOR])).toBe(0);
    expect(await asTenant(TENANT_A, OPERATOR, end, [TENANT_A, OPERATOR])).toBe(1);
    expect((await read(TENANT_A))?.message).toBe(SENTENCE);
  });

  it('one that began later than this clock says ends when it began, rather than not at all', async () => {
    // A clock put back between the two presses. As the owner, who is not
    // bound by the policies: no press begins one in the future.
    await q(
      `INSERT INTO organisation_hold (tenant_id, started_at, started_by) VALUES ($1, now() + interval '1 minute', $2)`,
      [TENANT_A, OPERATOR],
    );
    await expect(lift(TENANT_A, OPERATOR)).resolves.not.toBeNull();
    expect(await q('SELECT ended_at = started_at AS at_once, ended_by FROM organisation_hold')).toEqual([
      { at_once: true, ended_by: OPERATOR },
    ]);
  });

  it('is in the operator’s own name', async () => {
    await hold(TENANT_A, SENTENCE);
    const outcome = await asTenant(
      TENANT_A,
      OPERATOR,
      `UPDATE organisation_hold SET ended_at = now(), ended_by = $2 WHERE tenant_id = $1 RETURNING id`,
      [TENANT_A, SECOND_OPERATOR],
    );
    expect(String(outcome)).toMatch(/row-level security policy/);
  });
});

describe('what a hold said stays as it was written', () => {
  it('an operator changes neither its sentence, nor when and by whom it began', async () => {
    await hold(TENANT_A, SENTENCE);
    for (const change of [
      `message = 'we never said that'`,
      `started_at = now() - interval '1 day'`,
      `started_by = 'somebody else'`,
      `tenant_id = '${TENANT_B}'`,
    ]) {
      const outcome = await asTenant(
        TENANT_A,
        OPERATOR,
        `UPDATE organisation_hold SET ${change}, ended_at = now(), ended_by = $2 WHERE tenant_id = $1 RETURNING id`,
        [TENANT_A, OPERATOR],
      );
      expect(String(outcome), change).toMatch(/permission denied/);
    }
  });

  it('an ended one is neither ended again nor opened, and an open one is changed only by ending it', async () => {
    await hold(TENANT_A, SENTENCE);
    const outcome = await asTenant(
      TENANT_A,
      OPERATOR,
      `UPDATE organisation_hold SET ended_by = NULL WHERE tenant_id = $1 RETURNING id`,
      [TENANT_A],
    );
    expect(String(outcome)).toMatch(/row-level security policy/);
    await lift(TENANT_A);
    for (const change of [`ended_at = NULL, ended_by = NULL`, `ended_at = now(), ended_by = '${OPERATOR}'`]) {
      expect(
        await asTenant(TENANT_A, OPERATOR, `UPDATE organisation_hold SET ${change} WHERE tenant_id = $1 RETURNING id`, [
          TENANT_A,
        ]),
        change,
      ).toBe(0);
    }
  });

  it('nobody deletes one on the request path', async () => {
    await hold(TENANT_A, SENTENCE);
    for (const user of [OWNER, OPERATOR]) {
      const outcome = await asTenant(TENANT_A, user, `DELETE FROM organisation_hold WHERE tenant_id = $1 RETURNING id`, [
        TENANT_A,
      ]);
      expect(String(outcome), user).toMatch(/permission denied/);
    }
  });

  it('one that says it ended says who ended it, and none ends before it began', async () => {
    await hold(TENANT_A, SENTENCE);
    await expect(q(`UPDATE organisation_hold SET ended_at = now() WHERE tenant_id = $1`, [TENANT_A])).rejects.toThrow(
      /organisation_hold_ended_by_somebody/,
    );
    await expect(
      q(`UPDATE organisation_hold SET ended_at = started_at - interval '1 second', ended_by = 'x' WHERE tenant_id = $1`, [
        TENANT_A,
      ]),
    ).rejects.toThrow(/organisation_hold_ends_after_start/);
  });
});

describe('an answer that is none', () => {
  it('throws, rather than read as “not held”, which would start work', async () => {
    const answers = (result: unknown) => ({ execute: () => Promise.resolve(result) }) as unknown as PgDatabase;
    for (const result of [undefined, null, {}, { rows: null }, 7]) {
      await expect(readOrganisationHold(answers(result), TENANT_A)).rejects.toThrow(/answered no rows/);
      await expect(heldOrganisations(answers(result))).rejects.toThrow(/answered no rows/);
      await expect(liftOrganisationHold(answers(result), TENANT_A, OPERATOR)).rejects.toThrow(/answered no rows/);
      await expect(holdOrganisation(answers(result), TENANT_A, { by: OPERATOR })).rejects.toThrow(/answered no rows/);
    }
    await expect(heldOrganisations(answers({ rows: [{}] }))).rejects.toThrow(/without an id/);
    await expect(readOrganisationHold(answers({ rows: [{ started_at: 'soon' }] }), TENANT_A)).rejects.toThrow(RangeError);
  });
});

describe('the operator’s own list', () => {
  const listed = (user: string) =>
    withSubject(driver, user, async (db) => {
      const result = await db.execute(
        sql`SELECT tenant_id, held_since IS NOT NULL AS held, hold_message
              FROM public.support_tenants WHERE tenant_id IN (${TENANT_A}::uuid, ${TENANT_B}::uuid) ORDER BY tenant_id`,
      );
      return result.rows;
    });

  it('serves the open hold beside its organisation, once each, and nothing after the lift', async () => {
    await hold(TENANT_A, 'An earlier one');
    await lift(TENANT_A);
    await hold(TENANT_A, SENTENCE);
    expect(await listed(OPERATOR)).toEqual([
      { tenant_id: TENANT_A, held: true, hold_message: SENTENCE },
      { tenant_id: TENANT_B, held: false, hold_message: null },
    ]);
    expect(await listed(OWNER)).toEqual([]);
    await lift(TENANT_A);
    expect(await listed(OPERATOR)).toEqual([
      { tenant_id: TENANT_A, held: false, hold_message: null },
      { tenant_id: TENANT_B, held: false, hold_message: null },
    ]);
  });
});
