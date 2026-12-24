// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A HOLD ON ONE ORGANISATION, AS THE WORKER MEETS IT (workplan 0143 T2d;
 * managed migration 0075).
 *
 * When one organisation's migrations had to stop, because of a tester's report
 * or a mistake of ours that touched their data alone, there were two ways: hold
 * the whole platform, or write statements by hand as the owner of the database.
 * An operator now holds that organisation alone, and lifts it again.
 *
 * On a throwaway Postgres with both chains, with the tick's own run and a
 * pass's own questions, on the roles they have in production:
 *
 *  1. **the tick starts none of a held organisation's migrations, and every
 *     other organisation's go on**; after the lift it starts theirs again, with
 *     nothing put back by hand;
 *  2. **a member changes nothing by writing one**: the owner of an organisation,
 *     who is in its scope with every press they make, can begin no hold on it
 *     and lift none. The database refuses, not the door in front of it;
 *  3. **a pass that is already copying stops**, for the held organisation and
 *     for no other, and may go on after the lift.
 *
 * WHY A DATABASE. The tick reads past row security, as `ownpace_system`, and
 * the pass within it, as `app_user`: the same hold through two doors with
 * different grants. A fake answers whatever it was told, and a hold the tick
 * may not read is a tick that fails, or worse, one that starts.
 *
 * The refusals of the doors a person presses are the API's
 * (`a-hold-that-holds-every-door.unit.test.ts`), who may write what is the
 * managed package's (`organisation-hold-under-rls.unit.test.ts`), and the words
 * a stopped pass leaves are in `a-closed-organisation-gets-no-pass.unit.test.ts`.
 *
 * Handed its database (`an-integration-test-is-handed-its-database`): it reads
 * `TEST_DATABASE_URL` and derives both roles' URLs from it. The tick opens its
 * pool from `SYSTEM_DATABASE_URL` when it is imported, so this file sets that
 * in its own process first, and puts it back after. The database is shared with
 * the other integration files, so every assertion is about this file's own two
 * organisations.
 *
 * UUID family: 0143d202-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { sql } from 'drizzle-orm';
import { Pool } from 'pg';
import { createPgDb, withTenant } from '@openmig/ledger';
import { holdOrganisation, liftOrganisationHold } from '@openmig/managed';
import { asMappingId, asTenantId } from '@openmig/shared';
import { passStepBefore, whyThePassStops, whyThisDataTypeStops } from './stopping-a-pass.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

/** The role a pass and the API connect as: row security binds it. */
function asAppUser(url: string): string {
  const parsed = new URL(url);
  parsed.username = 'app_user';
  parsed.password = 'app_password';
  return parsed.toString();
}

/**
 * The role the tick connects as: the owner's connection with its role set at
 * the start, so every statement runs as `ownpace_system` and nothing needs its
 * password, which only `a-system-role-that-is-not-the-owner` sets.
 */
function asSystemRole(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set('options', '-c role=ownpace_system');
  return parsed.toString();
}

const P = '0143d202-e29b-41d4-a716-4466554400';
const HELD = `${P}01`;
const OTHER = `${P}02`;
const HELD_MAPPING = `${P}13`;
const OTHER_MAPPING = `${P}23`;
const OPERATOR = 'operator-subject-0143d202';
const MEMBER = 'owner-of-the-held-organisation-0143d202';

/** Both of this file's organisations, each with one migration that is due. */
const ORGANISATIONS = [
  { tenant: HELD, connection: `${P}11`, box: `${P}12`, mapping: HELD_MAPPING },
  { tenant: OTHER, connection: `${P}21`, box: `${P}22`, mapping: OTHER_MAPPING },
] as const;

const TICK_BEATS = ['managed-sync-tick', 'managed-sync-tick-pg-boss', 'managed-sync-tick-trigger'];
const ENV = ['SYSTEM_DATABASE_URL', 'APP_DATABASE_URL', 'MAX_PASSES_IN_FLIGHT', 'MAX_PASSES_PER_ORGANISATION'];

let owner: ReturnType<typeof createPgDb>;
let asWorker: Pool;
let tick: (payload: unknown, context: unknown) => Promise<Record<string, unknown>>;
const saved: Record<string, string | undefined> = {};

/** What the tick asked its runner to start, for this file's organisations. */
let started: string[] = [];
const standInRunner = {
  name: 'pg-boss' as const,
  enqueue: async (_queue: 'run-delta-sync', payload: { tenantId: string; mappingId: string }) => {
    if (ORGANISATIONS.some((o) => o.tenant === payload.tenantId)) started.push(payload.mappingId);
    return { runId: '00000000-0000-4000-8000-000000000000' };
  },
  enqueueAndWait: async () => {
    throw new Error('no run here waits for a pass');
  },
  verdict: async () => 'finished' as const,
  cancel: async () => undefined,
};

/** One whole tick: which of this file's migrations it started, and what it said of itself. */
async function aTick(): Promise<{ started: string[]; summary: Record<string, unknown> }> {
  started = [];
  const summary = await tick({}, { runner: standInRunner });
  return { started: [...started].sort(), summary };
}

/** In one organisation's scope on the application role, acting as this subject, as the doors do. */
const actingAs = <T,>(user: string, tenant: string, fn: Parameters<typeof withTenant<T>>[2]) =>
  withTenant<T>(asWorker, tenant, async (db) => {
    await db.execute(sql`SELECT set_config('app.current_user', ${user}, true)`);
    return fn(db);
  });
const hold = (tenant: string, by = OPERATOR) => actingAs(by, tenant, (db) => holdOrganisation(db, tenant, { by }));
const lift = (tenant: string, by = OPERATOR) => actingAs(by, tenant, (db) => liftOrganisationHold(db, tenant, by));

const theirs = sql`tenant_id IN (${HELD}, ${OTHER})`;
async function forgetThisFilesRows(): Promise<void> {
  for (const table of ['organisation_hold', 'run', 'scope_selection', 'mailbox_mapping', 'mailbox', 'connection', 'tenant_member']) {
    await owner.execute(sql`DELETE FROM ${sql.identifier(table)} WHERE ${theirs}`);
  }
  await owner.execute(sql`DELETE FROM tenant WHERE id IN (${HELD}, ${OTHER})`);
  await owner.execute(sql`DELETE FROM platform_operator WHERE user_id = ${OPERATOR}`);
  // Another file's beat would make this file's ticks wait for a runner that is not there.
  for (const beat of TICK_BEATS) await owner.execute(sql`DELETE FROM sync_tick_beat WHERE task = ${beat}`);
}

beforeAll(async () => {
  owner = createPgDb(PG_CONNECTION_STRING);
  await forgetThisFilesRows();
  await owner.execute(sql`INSERT INTO platform_operator (user_id, email) VALUES (${OPERATOR}, 'operator@example.invalid')`);
  for (const o of ORGANISATIONS) {
    await owner.execute(sql`INSERT INTO tenant (id, name, status) VALUES (${o.tenant}, 'A hold on one', 'active')`);
    await owner.execute(sql`
      INSERT INTO connection (id, tenant_id, role, kind, display_name, status)
      VALUES (${o.connection}, ${o.tenant}, 'source', 'imap', 'mail', 'connected')`);
    await owner.execute(sql`
      INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
      VALUES (${o.box}, ${o.tenant}, ${o.connection}, 'user', 'someone@example.invalid')`);
    await owner.execute(sql`
      INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, name, status)
      VALUES (${o.mapping}, ${o.tenant}, ${o.box}, 'due', 'active')`);
    await owner.execute(sql`
      INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES (${o.tenant}, ${o.mapping}, 'email', true)`);
  }
  await owner.execute(sql`
    INSERT INTO tenant_member (tenant_id, user_id, email, role, status)
    VALUES (${HELD}, ${MEMBER}, 'owner@example.invalid', 'owner', 'active')`);

  asWorker = new Pool({ connectionString: asAppUser(PG_CONNECTION_STRING), max: 2 });
  for (const name of ENV) saved[name] = process.env[name];
  process.env.SYSTEM_DATABASE_URL = asSystemRole(PG_CONNECTION_STRING);
  process.env.APP_DATABASE_URL = asAppUser(PG_CONNECTION_STRING);
  // Another file's due migrations may not take this one's place under the caps.
  process.env.MAX_PASSES_IN_FLIGHT = '100000';
  process.env.MAX_PASSES_PER_ORGANISATION = '100000';
  tick = (await import('./managed-sync-tick.ts')).managedSyncTickRun as unknown as typeof tick;
}, 120_000);

beforeEach(async () => {
  await owner.execute(sql`DELETE FROM organisation_hold WHERE ${theirs}`);
});

afterAll(async () => {
  for (const name of ENV) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
  await asWorker?.end();
  if (owner) {
    await forgetThisFilesRows();
    await owner.$pool.end();
  }
});

describe('the tick', () => {
  it('starts both organisations’ migrations while neither is held, so the cases below mean something', async () => {
    const { started: both, summary } = await aTick();
    expect(both).toEqual([HELD_MAPPING, OTHER_MAPPING]);
    expect(summary.onHold).toBe(0);
  });

  it('starts none of a held organisation’s, starts the other’s, and says how many it left', async () => {
    await hold(HELD);
    const { started: some, summary } = await aTick();
    expect(some).toEqual([OTHER_MAPPING]);
    // Counted among the active ones, so "how many are there" and "how many are held" add up.
    expect(summary.onHold).toBe(1);
    expect(summary.active).toBeGreaterThanOrEqual(2);
    // Not said as one that waits for its turn: nothing starts it but the lift.
    expect(summary.waiting).not.toContain(HELD_MAPPING);
  });

  it('starts them again on the first tick after the lift: the organisation and its migration were never changed', async () => {
    const asItIs = async () =>
      ((
        await owner.execute(sql`
          SELECT t.status AS organisation, m.status AS migration
            FROM tenant t JOIN mailbox_mapping m ON m.tenant_id = t.id WHERE t.id = ${HELD}`)
      ) as { rows: unknown[] }).rows;
    const before = await asItIs();
    await hold(HELD);
    expect(await asItIs()).toEqual(before);
    expect((await aTick()).started).toEqual([OTHER_MAPPING]);
    await lift(HELD);
    expect(await asItIs()).toEqual(before);
    expect((await aTick()).started).toEqual([HELD_MAPPING, OTHER_MAPPING]);
  });

  it('starts nobody’s when it cannot read which are held, and the next minute’s tick asks again', async () => {
    await hold(HELD);
    await owner.execute(sql`REVOKE SELECT (tenant_id, ended_at) ON organisation_hold FROM ownpace_system`);
    try {
      // Its own words are in the log; what a run throws names the job alone.
      await expect(aTick()).rejects.toThrow(/managed-sync-tick failed/);
      expect(started).toEqual([]);
    } finally {
      await owner.execute(sql`GRANT SELECT (tenant_id, ended_at) ON organisation_hold TO ownpace_system`);
    }
    expect((await aTick()).started).toEqual([OTHER_MAPPING]);
  });
});

describe('a member of the organisation', () => {
  it('begins no hold on it: the database refuses the row, and the tick goes on starting its migration', async () => {
    await expect(hold(HELD, MEMBER)).rejects.toThrow();
    expect((await aTick()).started).toEqual([HELD_MAPPING, OTHER_MAPPING]);
  });

  it('lifts none either: it stays, and the tick starts nothing of theirs', async () => {
    await hold(HELD);
    expect(await lift(HELD, MEMBER)).toBeNull();
    expect((await aTick()).started).toEqual([OTHER_MAPPING]);
  });
});

describe('a pass that is already copying', () => {
  const ask = async (tenant: string, mapping: string) => ({
    between: await whyThePassStops(asWorker, asTenantId(tenant), asMappingId(mapping)),
    before: await passStepBefore(asWorker, asTenantId(tenant), asMappingId(mapping), 'email'),
    inside: await whyThisDataTypeStops(asWorker, asTenantId(tenant), asMappingId(mapping), 'email'),
  });
  const GOES_ON = { between: null, before: { run: true }, inside: null };

  it('stops, between two data types and inside one, for the held organisation and no other', async () => {
    expect(await ask(HELD, HELD_MAPPING)).toEqual(GOES_ON);
    await hold(HELD);
    expect(await ask(HELD, HELD_MAPPING)).toEqual({
      between: 'organisation_held',
      before: { halt: 'organisation_held' },
      inside: 'organisation_held',
    });
    expect(await ask(OTHER, OTHER_MAPPING)).toEqual(GOES_ON);
  });

  it('may go on once it is lifted', async () => {
    await hold(HELD);
    await lift(HELD);
    expect(await ask(HELD, HELD_MAPPING)).toEqual(GOES_ON);
  });
});
