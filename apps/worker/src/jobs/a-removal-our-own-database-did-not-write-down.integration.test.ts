// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REMOVAL THAT REACHED THE NEW SYSTEM WHILE OUR OWN DATABASE FAILED
 * (ADR-0024; 2026-12-24), against a real ledger.
 *
 * On managed a removal is a job, and its outcome lands on an `apply_receipt`
 * the page reads. The job removes the copy, writes that on the item's row, and
 * then on the receipt. When our database failed between the first and the
 * second, the receipt said that removing the copy had gone wrong, though it was
 * gone. The queue's next try then met a mail server that could only answer that
 * the mail was not there, and the receipt said that nothing had been changed.
 *
 * Here the job runs over a real PostgreSQL that takes no write to the item's
 * row from the moment the copy is gone, on a role that may not write it, for as
 * long as the case says. The new system is stood in, and answers as the mail
 * server's writer does: a mail that is not there may have been moved, unless it
 * is told that a copy which is gone counts.
 *
 *  - A moment's failure: the receipt ends *applied*, by itself.
 *  - A longer one: the receipt stays under way and says no failure, and the
 *    queue's next try writes the removal down. On its last try the receipt says
 *    what happened, and the next press ends it.
 *  - A worker stopped right after the removal: the next try writes it down,
 *    also when a try in between could not reach the new system.
 *  - The copy is removed once in all of them, and nothing else is.
 *  - A mail its owner filed elsewhere is not taken for a removed one.
 *  - A database that takes no write before the removal: nothing is removed.
 *
 * Runs against a Testcontainers Postgres (pnpm test:integration), in a database
 * of its own made from it and dropped after, so the rights it takes away are
 * taken from no other test. UUID family: 0024c1e0-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { Pool } from 'pg';
import { applyDeletion } from '@openmig/core';
import { PgLedger, runMigrations, tenantScopedDb } from '@openmig/ledger';
import { asMappingId, asTenantId, type RemovalResult } from '@openmig/shared';
import { APPLY_TRIES, applyOneItem, type ApplyJob } from './apply-one-item.ts';

const ADMIN_URL = process.env.TEST_DATABASE_URL;
if (!ADMIN_URL) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const P = '0024c1e0-e29b-41d4-a716-4466554400';
const TENANT = asTenantId(`${P}01`);
const CONNECTION = `${P}02`;
const SOURCE_BOX = `${P}03`;
const TARGET_BOX = `${P}04`;
const MAPPING = asMappingId(`${P}05`);

/** The new system: the mails that are there, and how often each was removed. */
const newSystem = vi.hoisted(() => ({
  there: new Set<string>(),
  removed: [] as string[],
  /** Set while nothing reaches it. */
  outOfReach: undefined as Error | undefined,
  /** Runs once the copy is gone, before the answer. */
  onceGone: async (): Promise<void> => {},
}));

vi.mock('@openmig/orchestration/build-deps-from-mapping', async (original) => ({
  ...(await original<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
  buildDomainDepsFromMapping: async (pool: Pool, tenantId: string) => ({
    ledger: new PgLedger(tenantScopedDb(pool, tenantId)),
    target: {
      removeItem: async (id: string, options?: { goneCounts?: boolean }): Promise<RemovalResult> => {
        if (newSystem.outOfReach) throw newSystem.outOfReach;
        if (!newSystem.there.delete(id)) return options?.goneCounts === true ? { kind: 'binned' } : {};
        newSystem.removed.push(id);
        await newSystem.onceGone();
        return { kind: 'binned' };
      },
    },
    stillTheAuthority: () => Promise.resolve(true),
    close: () => Promise.resolve(),
  }),
}));

/** The deletion job, as `run-apply-deletion.ts` hands it to the run it shares. */
const JOB: ApplyJob = {
  name: 'run-apply-deletion',
  action: 'deletion',
  apply: applyDeletion,
  removed: (item, kind) => `removed ${item} (${kind})`,
  doing: 'removing the copy',
};

const DATABASE = `removal_not_written_${randomBytes(4).toString('hex')}`;
let admin: Pool;
let owner: Pool;
/** The job's pool: `app_user`, under row security, as `openTaskPools` makes it. */
let pool: Pool;

const urlOf = (role?: { name: string; password: string }): string => {
  const url = new URL(ADMIN_URL);
  url.pathname = `/${DATABASE}`;
  if (role) Object.assign(url, { username: role.name, password: role.password });
  return url.toString();
};

/** Our own database, refusing every write to an item's row, or taking them again. */
const takesNoItem = () => owner.query('REVOKE UPDATE ON item FROM app_user');
const takesThem = () => owner.query('GRANT UPDATE ON item TO app_user');

/** A mail that was copied, and that the old system has reported deleted since. */
async function copied(mail: string): Promise<void> {
  newSystem.there.add(`uid-${mail}`);
  await new PgLedger(tenantScopedDb(owner, TENANT)).recordIfAbsent({
    tenantId: TENANT,
    mappingId: MAPPING,
    itemType: 'email',
    naturalKeyHash: mail,
    contentHash: `bytes-of-${mail}`,
    targetId: `uid-${mail}`,
    targetVersion: '42',
    collection: 'INBOX',
    createdAt: new Date().toISOString(),
    sizeBytes: 10,
    status: 'copied',
  });
  await owner.query('UPDATE item SET deletion_reported_at = now() WHERE mapping_id = $1 AND natural_key_hash = $2', [MAPPING, mail]);
}

/** A press: the receipt the door opens. */
async function pressed(mail: string): Promise<string> {
  const { rows } = await owner.query<{ id: string }>(
    `INSERT INTO apply_receipt (tenant_id, mapping_id, natural_key_hash, action, state) VALUES ($1, $2, $3, 'deletion', 'queued') RETURNING id`,
    [TENANT, MAPPING, mail],
  );
  return rows[0]!.id;
}

const theJob = (mail: string, receiptId: string, attempt = 1) =>
  applyOneItem(JOB, pool, { tenantId: TENANT, mappingId: MAPPING, naturalKeyHash: mail, receiptId }, attempt);

/** The receipt as the API serves it: what is under way says that alone. */
async function served(receiptId: string) {
  const { rows } = await owner.query<{ state: string; kind: string | null; code: string | null; reason: string | null }>(
    'SELECT state, kind, code, reason FROM apply_receipt WHERE id = $1',
    [receiptId],
  );
  const { state, kind, code, reason } = rows[0]!;
  if (state === 'applied') return { state, kind };
  if (state === 'refused') return { state, code, reason };
  return state === 'failed' ? { state, reason } : { state };
}

const rowOf = async (mail: string) =>
  (await owner.query<{ status: string }>('SELECT status FROM item WHERE mapping_id = $1 AND natural_key_hash = $2', [MAPPING, mail])).rows[0]!.status;

let said: string[];

beforeAll(async () => {
  admin = new Pool({ connectionString: ADMIN_URL, max: 1 });
  await admin.query(`CREATE DATABASE ${DATABASE}`);
  await runMigrations({ connectionString: urlOf(), logger: () => {} });
  owner = new Pool({ connectionString: urlOf(), max: 2 });
  pool = new Pool({ connectionString: urlOf({ name: 'app_user', password: 'app_password' }), max: 4 });
  await owner.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'A removal not written down', 'active')`, [TENANT]);
  await owner.query(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config) VALUES ($1, $2, 'target', 'imap', 'fixture', 'connected', '{}')`,
    [CONNECTION, TENANT],
  );
  await owner.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $3, $4, 'user'), ($2, $3, $4, 'user')`, [
    SOURCE_BOX,
    TARGET_BOX,
    TENANT,
    CONNECTION,
  ]);
  await owner.query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status) VALUES ($1, $2, $3, $4, 'active')`,
    [MAPPING, TENANT, SOURCE_BOX, TARGET_BOX],
  );
  await owner.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [TENANT, MAPPING]);
}, 120_000);

afterAll(async () => {
  // Without FORCE: each pool is ended first, and Postgres waits for its connections to be gone.
  await pool.end();
  await owner.end();
  await admin.query(`DROP DATABASE IF EXISTS ${DATABASE}`);
  await admin.end();
}, 60_000);

beforeEach(async () => {
  newSystem.there.clear();
  newSystem.removed = [];
  newSystem.outOfReach = undefined;
  newSystem.onceGone = async () => {};
  await owner.query('DELETE FROM apply_receipt');
  await owner.query('DELETE FROM item');
  said = [];
  for (const level of ['error', 'warn', 'log', 'info'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void said.push(args.map(String).join(' ')));
  }
});

afterEach(async () => {
  vi.restoreAllMocks();
  await takesThem();
});

describe('a removal that reached the new account while our own database failed (ADR-0024)', () => {
  it('ends applied by itself when our database fails for a moment', async () => {
    await copied('a');
    const receipt = await pressed('a');
    newSystem.onceGone = async () => {
      await takesNoItem();
      setTimeout(() => void takesThem(), 700);
    };

    await theJob('a', receipt);

    expect(await served(receipt)).toEqual({ state: 'applied', kind: 'binned' });
    expect(await rowOf('a')).toBe('tombstoned');
    expect(newSystem.removed).toEqual(['uid-a']);
  }, 60_000);

  it('stays under way through a longer failure, and says what happened on the last try; the next try, or press, ends it', async () => {
    for (const mail of ['b', 'c']) await copied(mail);
    const [first, last] = [await pressed('b'), await pressed('c')];
    newSystem.onceGone = async () => void (await takesNoItem());

    // Two jobs in the same failure: one on its first try, one on its last.
    const [b, c] = await Promise.allSettled([theJob('b', first), theJob('c', last, APPLY_TRIES)]);
    expect(newSystem.removed.sort()).toEqual(['uid-b', 'uid-c']);

    // The queue tries this one again, so the page goes on waiting, and is told no failure.
    expect(b.status, 'the queue was not told to try again').toBe('rejected');
    expect(await served(first)).toEqual({ state: 'queued' });
    // Nobody tries this one again: it says that the copy is gone, and what ends it.
    expect(c.status).toBe('fulfilled');
    expect(await served(last)).toEqual({
      state: 'refused',
      code: 'removed_record_pending',
      reason: expect.stringMatching(/^The copy was removed from the new account\..*removes nothing more\.$/s),
    });
    // The operator's log has it too, by what it is.
    expect(said.filter((line) => line.includes('[apply] email: removed the target copy of item'))).toHaveLength(2);
    expect(said.join('\n')).not.toContain('job failed');

    await takesThem();
    await theJob('b', first, 2);
    expect(await served(first)).toEqual({ state: 'applied', kind: 'binned' });
    const again = await pressed('c');
    await theJob('c', again);
    expect(await served(again)).toEqual({ state: 'applied', kind: 'binned' });
    for (const mail of ['b', 'c']) expect(await rowOf(mail)).toBe('tombstoned');
    expect(newSystem.removed, 'removed a second time').toHaveLength(2);
  }, 90_000);

  it('is written down by the next try when the worker stops right after the removal', async () => {
    await copied('d');
    const receipt = await pressed('d');
    // The mail is gone, and the worker with it: nothing after this happens.
    await new Promise<void>((gone) => {
      newSystem.onceGone = () => (gone(), new Promise<void>(() => {}));
      void theJob('d', receipt);
    });
    expect(await served(receipt)).toEqual({ state: 'queued' });

    // The next try cannot ask the new system anything. The mail may well be gone, so this is no failure to remove it.
    newSystem.outOfReach = new Error('connect ECONNREFUSED');
    await expect(theJob('d', receipt, 2)).rejects.toThrow();
    expect(await served(receipt)).toEqual({ state: 'queued' });

    newSystem.outOfReach = undefined;
    await theJob('d', receipt, 3);
    expect(await served(receipt)).toEqual({ state: 'applied', kind: 'binned' });
    expect(await rowOf('d')).toBe('tombstoned');
    expect(newSystem.removed).toEqual(['uid-d']);
  }, 60_000);

  it('is ended by the next press when no try after it reached the new account', async () => {
    await copied('h');
    const receipt = await pressed('h');
    await new Promise<void>((gone) => {
      newSystem.onceGone = () => (gone(), new Promise<void>(() => {}));
      void theJob('h', receipt);
    });
    newSystem.outOfReach = new Error('connect ECONNREFUSED');
    await expect(theJob('h', receipt, APPLY_TRIES)).rejects.toThrow('ECONNREFUSED');
    expect(await served(receipt)).toEqual({ state: 'failed', reason: 'connect ECONNREFUSED' });

    newSystem.outOfReach = undefined;
    const again = await pressed('h');
    await theJob('h', again);
    expect(await served(again)).toEqual({ state: 'applied', kind: 'binned' });
    expect(newSystem.removed).toEqual(['uid-h']);
  }, 60_000);

  it('ends applied when the row was written and only the receipt was not', async () => {
    await copied('e');
    const receipt = await pressed('e');
    newSystem.onceGone = async () => void (await owner.query('REVOKE UPDATE ON apply_receipt FROM app_user'));
    try {
      await expect(theJob('e', receipt)).rejects.toThrow();
    } finally {
      await owner.query('GRANT UPDATE ON apply_receipt TO app_user');
    }
    expect(await rowOf('e')).toBe('tombstoned');
    expect(await served(receipt)).toEqual({ state: 'queued' });

    await theJob('e', receipt, 2);
    // How it went is not on record any more, and the page says so (`receipt.applied.unknown`).
    expect(await served(receipt)).toEqual({ state: 'applied', kind: null });
  }, 60_000);

  it('does not take a mail its owner filed elsewhere for one that was removed, not after a try that failed either', async () => {
    await copied('f');
    const receipt = await pressed('f');
    // The first try did not reach the new system, and before the next one its owner moved the mail there.
    newSystem.outOfReach = new Error('connect ECONNREFUSED');
    await expect(theJob('f', receipt)).rejects.toThrow('ECONNREFUSED');
    expect(await served(receipt)).toEqual({ state: 'failed', reason: 'connect ECONNREFUSED' });
    newSystem.outOfReach = undefined;
    newSystem.there.delete('uid-f');

    await theJob('f', receipt, 2);
    expect(await served(receipt)).toMatchObject({ state: 'refused', code: 'target_cannot_remove' });
    // Nor on the next press.
    const again = await pressed('f');
    await theJob('f', again);
    expect(await served(again)).toMatchObject({ state: 'refused', code: 'target_cannot_remove' });
    expect(await rowOf('f')).toBe('copied');
  }, 60_000);

  it('removes nothing while our database takes no write to begin with', async () => {
    await copied('g');
    const receipt = await pressed('g');
    await owner.query('REVOKE UPDATE ON apply_receipt FROM app_user');
    try {
      await expect(theJob('g', receipt)).rejects.toThrow();
    } finally {
      await owner.query('GRANT UPDATE ON apply_receipt TO app_user');
    }
    expect(newSystem.removed, 'removed with a database that could not write it down').toEqual([]);

    await theJob('g', receipt, 2);
    expect(await served(receipt)).toEqual({ state: 'applied', kind: 'binned' });
    expect(newSystem.removed).toEqual(['uid-g']);
  }, 60_000);
});
