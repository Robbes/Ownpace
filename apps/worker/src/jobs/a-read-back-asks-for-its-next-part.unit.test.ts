// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A READ-BACK'S JOB ASKS FOR ITS NEXT PART (2026-12-23).
 *
 * `run-confirmation` read a whole account in one job, which the queue kills
 * after an hour. It reads for fifty minutes now, puts the next part on its own
 * queue and ends. What a part reads and writes is the shared orchestration's
 * (`a-read-back-that-could-not-finish` in packages/orchestration); this holds
 * the job around it:
 *
 *  - the deadline is counted from when the job began, inside the queue's limit,
 *    and so is the end it makes to a read still going, before the worker's kill;
 *  - the next part carries the id of the job that began the read-back, an id
 *    and nothing else, on the migration's own lane;
 *  - every attempt of a job is the same read-back, so one that takes over from
 *    a killed one reads on, and asks for the same next part, not for another;
 *  - under an operator's hold no part starts: it opens no run row, and puts
 *    itself back for five minutes later. What is then on the queue is a job that
 *    waits for its time, which a deploy does not wait for (`deploy-live.sh`; the
 *    real queue's half is in `job-runner.integration.test.ts`);
 *  - the run row names its job, so the tick can ask the runner after it.
 *
 * Driven: the job's own run over a real ledger (PGlite, both chains) as
 * `app_user`, with the target, the clock and the runner stood in.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { pgliteDriver, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import {
  READ_BACK_PART_DEADLINE_MS,
  READ_BACK_PART_ENDS_BY_MS,
  READ_BACK_PART_LIMIT_MS,
  naturalKeyHash,
  setAppEventSink,
  type DiscoveryDomain,
  type TargetEntry,
} from '@openmig/shared';
import { JOB_CATALOG, killMarginSeconds } from '@openmig/scheduler/pg-boss';
import type { JobRunnerPort, RunContext } from './run-context.ts';

/** What the stand-ins below see, shared with the hoisted mocks. */
const stand = vi.hoisted(() => ({
  /** The PGlite driver, handed to the job as its tenant pool. */
  driver: undefined as unknown,
  /** The mails on the target, and what was read of them. */
  mails: [] as string[],
  reads: [] as string[],
  /** Called as each mail is read. */
  onRead: undefined as undefined | ((key: string) => void),
}));

vi.mock('./task-pools.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./task-pools.ts')>()),
  openTaskPools: () => ({ tenant: stand.driver, end: () => Promise.resolve() }),
}));

// The rate budget speaks node-postgres alone, which PGlite does not; its own tests hold it.
vi.mock('@openmig/ledger', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/ledger')>()),
  PgRateBudget: class {
    acquire = () => Promise.resolve();
  },
}));

// The managed opener reads connection rows and opens a mailbox; this target is a list.
vi.mock('@openmig/orchestration/build-reindexers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/build-reindexers')>()),
  managedOpener: () => (domain: DiscoveryDomain) =>
    domain === 'email'
      ? Promise.resolve({
          target: {
            async *listEntries(): AsyncIterable<TargetEntry> {
              for (const [i, key] of stand.mails.entries()) yield { naturalKey: key, targetId: `mail-${i}`, mailboxId: 'INBOX' };
            },
            contentHashFor: async (entry: TargetEntry) => {
              stand.reads.push(entry.naturalKey);
              stand.onRead?.(entry.naturalKey);
              return 'a-hash';
            },
          },
          close: () => Promise.resolve(),
        })
      : Promise.reject(new Error(`no ${domain} target`)),
}));

// UUID family 0117d3ae-…, unused elsewhere in the repo.
const P = '0117d3ae-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const MAPPING = `${P}05`;
const JOB = `${P}a1`;
const NEXT_JOB = `${P}a2`;

let owner: LedgerDriver;
let run: (payload: unknown, context: RunContext) => Promise<Record<string, unknown>>;

async function query<R = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<R[]> {
  const conn = await owner.acquire();
  try {
    return (await conn.query<R>(text, params)).rows;
  } finally {
    conn.release();
  }
}

/** By which the queue hands back a next part that this job asked for before. */
const askedForBy = (job: string) => ({ idempotency: { key: `after:${job}`, ttlSeconds: 86_400 } });

/** The runner: what it was asked to put on a queue. */
let enqueued: unknown[][] = [];
const runner = {
  name: 'pg-boss',
  enqueue: async (...asked: unknown[]) => {
    enqueued.push(asked);
    return { runId: NEXT_JOB };
  },
  enqueueAndWait: () => Promise.reject(new Error('a read-back waits for nothing')),
  verdict: () => Promise.reject(new Error('a read-back asks after no run')),
  cancel: () => Promise.reject(new Error('a read-back cancels no run')),
} as unknown as JobRunnerPort;

const aJob = (runId: string, more: Record<string, unknown> = {}) =>
  run({ tenantId: TENANT, mappingId: MAPPING, ...more }, { runId, attempt: 1, runner });

const runRows = () =>
  query<{ status: string; orchestrator_ref: string | null; stats: { itemsProcessed?: number; readBack?: Record<string, unknown> } }>(
    `SELECT status, orchestrator_ref, stats FROM run WHERE tenant_id = $1 ORDER BY created_at`,
    [TENANT],
  );

/** The clock the job reads, moved on by hand; everything else keeps the real one. */
let ahead = 0;
const realNow = Date.now;

beforeAll(async () => {
  owner = pgliteDriver({});
  await runMigrations({ driver: owner, logger: () => {} });
  await runManagedMigrations({ driver: owner, logger: () => {} });
  owner = { ...owner, role: undefined };
  await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'a read-back in jobs', 'active')`, [TENANT]);
  for (const [id, role, config] of [
    [`${P}02`, 'source', '{}'],
    [`${P}06`, 'target', '{"host":"mail.example.org"}'],
  ]) {
    await query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config) VALUES ($1, $2, $3, 'imap', 'fixture', 'connected', $4::jsonb)`,
      [id, TENANT, role, config],
    );
  }
  for (const [id, connection] of [
    [`${P}03`, `${P}02`],
    [`${P}04`, `${P}06`],
  ]) {
    await query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address) VALUES ($1, $2, $3, $4, 'person@example.org')`,
      [id, TENANT, connection, id],
    );
  }
  await query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, mode) VALUES ($1, $2, $3, $4, 'active', 'mirror')`,
    [MAPPING, TENANT, `${P}03`, `${P}04`],
  );
  await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [TENANT, MAPPING]);
  stand.driver = { ...owner, role: 'app_user' };
  run = (await import('./run-confirmation.ts')).runConfirmationRun as unknown as typeof run;
}, 120_000);

afterAll(async () => {
  await owner?.end();
});

beforeEach(async () => {
  setAppEventSink({ record: async () => {} });
  enqueued = [];
  ahead = 0;
  vi.spyOn(Date, 'now').mockImplementation(() => realNow() + ahead);
  stand.mails = Array.from({ length: 5 }, (_, i) => `<mail-${i}@example.org>`);
  stand.reads = [];
  stand.onRead = undefined;
  await query(`DELETE FROM run WHERE tenant_id = $1`, [TENANT]);
  await query(`DELETE FROM item WHERE tenant_id = $1`, [TENANT]);
  await query(`UPDATE platform_pause SET ended_at = now(), ended_by = 'test' WHERE ended_at IS NULL`);
  await query(`DELETE FROM organisation_hold`);
  for (const key of stand.mails) {
    await query(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, content_hash, status)
       VALUES ($1, $2, 'email', 'INBOX', $3, $4, 'a-hash', 'copied')`,
      [TENANT, MAPPING, key, naturalKeyHash(key)],
    );
  }
});

afterEach(() => {
  setAppEventSink(undefined);
  vi.restoreAllMocks();
});

/** The clock passes the part's deadline as the nth mail is read. */
const outOfTimeAfter = (n: number) => {
  stand.onRead = () => {
    if (stand.reads.length % 10 === n) ahead += READ_BACK_PART_DEADLINE_MS;
  };
};

describe('the job of a read-back larger than it can read', () => {
  it('has a deadline well inside the limit its queue gives it', () => {
    const { maxDurationSeconds } = JOB_CATALOG.find((job) => job.name === 'run-confirmation')!;
    expect(READ_BACK_PART_LIMIT_MS).toBe(maxDurationSeconds * 1000);
    expect(READ_BACK_PART_LIMIT_MS - READ_BACK_PART_DEADLINE_MS).toBeGreaterThanOrEqual(5 * 60_000);
  });

  it('ends a read that is still going a minute or more before the worker would kill the job', async () => {
    const { maxDurationSeconds } = JOB_CATALOG.find((job) => job.name === 'run-confirmation')!;
    const killedAt = (maxDurationSeconds - killMarginSeconds(maxDurationSeconds)) * 1000;
    expect(READ_BACK_PART_ENDS_BY_MS).toBeGreaterThan(READ_BACK_PART_DEADLINE_MS);
    expect(killedAt - READ_BACK_PART_ENDS_BY_MS).toBeGreaterThanOrEqual(60_000);

    // The clock each read is timed by, armed from when the job began.
    const armed = vi.spyOn(globalThis, 'setTimeout');
    await aJob(JOB);
    const longest = Math.max(...armed.mock.calls.map(([, ms]) => ms ?? 0));
    expect(READ_BACK_PART_ENDS_BY_MS - longest).toBeGreaterThanOrEqual(0);
    expect(READ_BACK_PART_ENDS_BY_MS - longest).toBeLessThan(60_000);
  });

  it('puts the next part on its own lane, naming the read-back by the job that began it', async () => {
    outOfTimeAfter(2);
    expect(await aJob(JOB)).toMatchObject({ started: true, outOfTime: 'continues' });
    expect(stand.reads).toHaveLength(2);
    expect(enqueued).toEqual([
      [
        'run-confirmation',
        { tenantId: TENANT, mappingId: MAPPING, readBackId: JOB },
        { serializeBy: `confirm:${MAPPING}`, tags: [`tenant:${TENANT}`, `mapping:${MAPPING}`], ...askedForBy(JOB) },
      ],
    ]);
    expect(await runRows()).toMatchObject([
      { status: 'succeeded', orchestrator_ref: JOB, stats: { itemsProcessed: 2, readBack: { id: JOB, continues: true } } },
    ]);
  });

  it('reads the rest in the next part, under a job of its own, and asks for no other', async () => {
    outOfTimeAfter(2);
    await aJob(JOB);
    stand.onRead = undefined;
    await aJob(NEXT_JOB, { readBackId: JOB });
    expect([...stand.reads].sort()).toEqual([...stand.mails].sort());
    expect(enqueued).toHaveLength(1);
    expect((await runRows()).at(-1)).toMatchObject({
      status: 'succeeded',
      orchestrator_ref: NEXT_JOB,
      stats: { itemsProcessed: 3, readBack: { id: JOB, before: 2 } },
    });
  });

  it('is the same read-back at its next attempt, so what a killed one read is not read again', async () => {
    outOfTimeAfter(3);
    await aJob(JOB);
    // As a kill leaves it: read and written down, the row open, nothing asked for.
    await query(`UPDATE run SET status = 'running', finished_at = NULL, stats = stats #- '{readBack,continues}' WHERE tenant_id = $1`, [TENANT]);
    enqueued = [];
    stand.onRead = undefined;
    await aJob(JOB);
    expect([...stand.reads].sort()).toEqual([...stand.mails].sort());
    expect((await runRows()).map((r) => r.status)).toEqual(['failed', 'succeeded']);
  });

  it('asks for one next part, by one key, however many of its attempts ask, and the next part by its own', async () => {
    outOfTimeAfter(1);
    await aJob(JOB);
    // The attempt was killed after it asked, before it closed its row.
    await query(`UPDATE run SET status = 'running', finished_at = NULL, stats = stats #- '{readBack,continues}' WHERE tenant_id = $1`, [TENANT]);
    stand.onRead = () => void (ahead += READ_BACK_PART_DEADLINE_MS);
    await aJob(JOB);
    await aJob(NEXT_JOB, { readBackId: JOB });
    expect(enqueued.map(([, , options]) => options)).toMatchObject([askedForBy(JOB), askedForBy(JOB), askedForBy(NEXT_JOB)]);
  });
});

describe('a part under an operator’s hold', () => {
  const HELD_ALL = `INSERT INTO platform_pause (message, started_by) VALUES ('a deploy', 'test')`;
  const HELD_THEM = `INSERT INTO organisation_hold (tenant_id, message, started_by) VALUES ('${TENANT}', 'we are looking', 'test')`;

  it.each([
    ['on everybody', [HELD_ALL], 'platform_held'],
    ['on this organisation alone (0143 T2d)', [HELD_THEM], 'organisation_held'],
    // The organisation's own first, as every door says it.
    ['on both', [HELD_ALL, HELD_THEM], 'organisation_held'],
  ])('%s: puts itself back for later and opens no run row, so what is left of it waits for its time', async (_on, holds, reason) => {
    for (const statement of holds) await query(statement);
    expect(await aJob(NEXT_JOB, { readBackId: JOB })).toEqual({ started: false, reason });
    expect(stand.reads).toEqual([]);
    expect(await runRows()).toEqual([]);
    expect(enqueued).toEqual([
      [
        'run-confirmation',
        { tenantId: TENANT, mappingId: MAPPING, readBackId: JOB },
        {
          serializeBy: `confirm:${MAPPING}`,
          tags: [`tenant:${TENANT}`, `mapping:${MAPPING}`],
          startAfterSeconds: 300,
          ...askedForBy(NEXT_JOB),
        },
      ],
    ]);
  });
});
