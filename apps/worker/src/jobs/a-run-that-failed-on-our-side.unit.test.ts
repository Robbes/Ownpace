// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A RUN THAT FAILED ON OUR SIDE STORES OUR SENTENCE, NOT THE ERROR (workplan
 * 0182 T6, D5 (a); 0006 §Y left the scan's half for alpha.28).
 *
 * Two of the worker's runs keep a failure on a row a person reads back: the
 * owner's Finish check on its `verification_run` (the Check page), and a
 * removal on its `apply_receipt` (the receipt the page polls). Each stored
 * the thrown error's text, whatever threw it. The API says both through its
 * failure rule (0136 T3), which reads a stored text by the words a target's
 * refusal is written in, and says the rest as stored. A fault of our own
 * reached the person as it was thrown: a database's words name a role, a
 * table, a host and a port, and Drizzle's error for a failed query is the
 * query itself and its parameters.
 *
 * Each run now tells the two apart. A fault of ours (our database, a query of
 * ours, an error in our code) is stored as the sentence every fault on our
 * side is said in, with a reference; the error goes to the log under that
 * reference, and the operator's log page records the fault under it, and the
 * run fails with the same reference. A refusal (a target's words, ours for
 * the person such as a closed organisation, a network that did not reach) is
 * stored as before, for the API's rule to say.
 *
 * Over a real ledger (PGlite); the targets, and the item a removal finds, are
 * stood in. The addresses are invented.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import pg from 'pg';
import type { Pool } from 'pg';
import { sql } from 'drizzle-orm';
import { createPgliteDb, runMigrations, withTenant, type LedgerDriver } from '@openmig/ledger';
import {
  CredentialRefusalError,
  asMappingId,
  asTenantId,
  organisationClosedRefusal,
  setAppEventSink,
  type AppEvent,
} from '@openmig/shared';

// UUID family 0182a600-…, unused elsewhere in the repo.
const P = '0182a600-e29b-41d4-a716-4466554400';
const TENANT = asTenantId(`${P}01`);
const CONNECTION = `${P}02`;
const SOURCE_MAILBOX = `${P}03`;
const TARGET_MAILBOX = `${P}04`;
const MAPPING = asMappingId(`${P}05`);
const RUN = `${P}06`;
const RECEIPT = `${P}07`;
const HASH = 'f'.repeat(64);

/** What a fault of ours names, in the cases below: none of it is the person's to read. */
const OUR_WORDS = /jobs_writer|jobs_vault|jobs-db\.internal\.invalid|6432|Failed query|params:|targetRef|SELECT/;

/** The sentence a fault on our side is said in, for a run doing `doing`. */
const OUR_SENTENCE = (doing: string) =>
  new RegExp(
    `^Something went wrong ${doing} — this is a fault on our side, not something your input caused\\. ` +
      'Reference ([0-9a-f]{8}): mention it when you contact us\\.$',
  );

let driver: LedgerDriver;

/** What the stand-ins below throw, set by each case. */
const thrown: { error: unknown } = { error: new Error('set by each case') };

// The scan's targets are built from the stored access; here building them
// throws what the case sets, which is the run itself failing, not a data type
// that could not be read (that is NOT_VERIFIABLE inside a done report).
vi.mock('@openmig/orchestration/build-reindexers', async (original) => ({
  ...(await original<typeof import('@openmig/orchestration/build-reindexers')>()),
  buildTargetReindexers: () => Promise.reject(thrown.error),
}));

// A removal's data type, built from the stored access: a ledger that finds the
// item, and a target the job's own `apply` below stands in for.
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (original) => ({
  ...(await original<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
  buildDomainDepsFromMapping: () =>
    Promise.resolve({
      ledger: { find: () => Promise.resolve({ naturalKeyHash: HASH }) },
      target: {},
      stillTheAuthority: () => Promise.resolve(true),
      close: () => Promise.resolve(),
    }),
}));

// The jobs open their pools at import (openTaskPools) and refuse without
// either URL. Nothing here connects through them: each run is handed the
// PGlite driver.
process.env.APP_DATABASE_URL ??= 'postgres://unused:unused@fault.test.invalid/none';
process.env.SYSTEM_DATABASE_URL ??= 'postgres://unused:unused@fault.test.invalid/none';

const { verifyForTheOwner } = await import('./run-verification.ts');
const { applyOneItem } = await import('./apply-one-item.ts');

const pool = () => driver as unknown as Pool;

/** One statement, on a connection taken and given back (PGlite has one). */
async function query<R = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(text, params)).rows;
  } finally {
    conn.release();
  }
}

/** What a run threw. */
async function thrownBy(run: Promise<unknown>): Promise<Error> {
  try {
    await run;
  } catch (error) {
    return error as Error;
  }
  throw new Error('the run did not fail');
}

/** The events recorded and the lines written while a run fails. */
function watch() {
  const events: AppEvent[] = [];
  setAppEventSink({ record: async (event) => void events.push(event) });
  const lines: string[] = [];
  const keep = (...args: unknown[]) =>
    void lines.push(
      args
        .map((a) => (a instanceof Error ? `${a.message}\n${a.stack}` : typeof a === 'string' ? a : JSON.stringify(a)))
        .join(' '),
    );
  vi.spyOn(console, 'error').mockImplementation(keep);
  vi.spyOn(console, 'warn').mockImplementation(keep);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  return { events, lines };
}

/**
 * The faults of ours each run is held to, as each would reach it.
 *
 * - A query of ours that failed, made here for real: Drizzle's own error over
 *   PGlite, whose message is the query and its parameters.
 * - The database refusing our own role, as node-postgres throws it.
 * - An error in our own code.
 */
async function faultsOfOurs(): Promise<Array<readonly [string, unknown]>> {
  const failedQuery = await withTenant(driver, TENANT, (db) =>
    db.execute(sql`SELECT secret FROM jobs_vault WHERE host = ${'jobs-db.internal.invalid:6432'}`),
  ).then(
    () => {
      throw new Error('the query was meant to fail');
    },
    (error: unknown) => error,
  );
  const refusedRole = Object.assign(
    new pg.DatabaseError('password authentication failed for user "jobs_writer"', 0, 'error'),
    { severity: 'FATAL', code: '28P01' },
  );
  return [
    ['a query of ours that failed', failedQuery],
    ['the database refusing our role', refusedRole],
    ['an error in our code', new TypeError("Cannot read properties of undefined (reading 'targetRef')")],
  ];
}

/** Refusals, stored as before for the API's failure rule to say. */
const REFUSALS: Array<readonly [string, () => unknown]> = [
  ['a refusal of ours for the person: the organisation is closed', () =>
    new CredentialRefusalError(organisationClosedRefusal({ closedAt: null, purgeAfter: null }))],
  ['a target’s refusal, in the words the failure rule reads', () =>
    new Error('DELETE https://dav.example.test/remote.php/dav/files/x/a.txt failed with status 403: Forbidden')],
  ['a network that did not reach, as fetch reports it', () =>
    Object.assign(new TypeError('fetch failed'), {
      cause: Object.assign(new Error('connect ECONNREFUSED 203.0.113.9:443'), { code: 'ECONNREFUSED' }),
    })],
];

beforeAll(async () => {
  driver = (await createPgliteDb({})).driver;
  await runMigrations({ driver, logger: () => {} });

  await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'faults', 'active')`, [TENANT]);
  await query(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
     VALUES ($1, $2, 'source', 'imap', 'fixture', 'connected', '{}'::jsonb)`,
    [CONNECTION, TENANT],
  );
  for (const [id, ext] of [
    [SOURCE_MAILBOX, 'src'],
    [TARGET_MAILBOX, 'dst'],
  ] as const) {
    await query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address)
       VALUES ($1, $2, $3, $4, 'someone@example.test')`,
      [id, TENANT, CONNECTION, ext],
    );
  }
  await query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, mode)
     VALUES ($1, $2, $3, $4, 'active', 'mirror')`,
    [MAPPING, TENANT, SOURCE_MAILBOX, TARGET_MAILBOX],
  );
  await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'file', true)`, [
    TENANT,
    MAPPING,
  ]);
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

afterEach(() => {
  setAppEventSink(undefined);
  vi.restoreAllMocks();
});

describe("the owner's Finish check (run-verification)", () => {
  const runRow = async () =>
    (await query<{ state: string; error: string | null }>(`SELECT state, error FROM verification_run WHERE id = $1`, [RUN]))[0]!;
  const scan = () => verifyForTheOwner(pool(), { tenantId: TENANT, mappingId: MAPPING, runId: RUN });

  /** The run the API opened, `running`, as the scan finds it. */
  async function opened(): Promise<void> {
    await query(`DELETE FROM verification_run WHERE id = $1`, [RUN]);
    await query(`INSERT INTO verification_run (id, tenant_id, mapping_id, state) VALUES ($1, $2, $3, 'running')`, [
      RUN,
      TENANT,
      MAPPING,
    ]);
  }

  beforeEach(opened);

  it('stores a fault of ours as our sentence, with a reference the log, the event and the run all carry', async () => {
    for (const [what, error] of await faultsOfOurs()) {
      await opened();
      const { events, lines } = watch();
      thrown.error = error;
      const failed = await thrownBy(scan());

      const row = await runRow();
      expect(row.state, what).toBe('failed');
      const said = OUR_SENTENCE('running the scan').exec(row.error ?? '');
      expect(said, `${what}: ${row.error}`).not.toBeNull();
      expect(row.error, what).not.toMatch(OUR_WORDS);
      const reference = said![1]!;

      // The error itself, in the log under that reference.
      const logged = lines.filter((line) => line.includes(`[ref ${reference}]`));
      expect(logged, what).toHaveLength(1);
      expect(logged[0], what).toMatch(OUR_WORDS);
      // The fault on the operator's log page, under the same reference.
      expect(events, what).toEqual([
        expect.objectContaining({
          level: 'error',
          event: 'task.run-verification.failed',
          reference,
          tenantId: TENANT,
          mappingId: MAPPING,
        }),
      ]);
      // And the run fails with it, so the job's own record names it too.
      expect(failed.message, what).toContain(`Reference ${reference}.`);
      expect(failed.message, what).not.toMatch(OUR_WORDS);

      setAppEventSink(undefined);
      vi.restoreAllMocks();
    }
  });

  it.each(REFUSALS)('stores %s as before', async (_what, make) => {
    watch();
    const error = make();
    thrown.error = error;
    const failed = await thrownBy(scan());
    const row = await runRow();
    expect(row.state).toBe('failed');
    expect(row.error).toBe((error as Error).message);
    expect(failed).toBe(error);
  });
});

describe('a removal (apply-one-item), both jobs', () => {
  const receiptRow = async () =>
    (await query<{ state: string; reason: string | null }>(`SELECT state, reason FROM apply_receipt WHERE id = $1`, [RECEIPT]))[0]!;
  const payload = { tenantId: TENANT, mappingId: MAPPING, naturalKeyHash: HASH, receiptId: RECEIPT };
  const JOBS = [
    ['run-apply-deletion', 'deletion', 'removing the copy'],
    ['run-apply-relocation', 'relocation', 'removing the old copy'],
  ] as const;
  const jobThatThrows = (name: string, doing: string) => ({
    name,
    doing,
    apply: () => Promise.reject(thrown.error),
    removed: (item: string) => `removed ${item}`,
  });

  beforeEach(async () => {
    await query(`DELETE FROM apply_receipt WHERE id = $1`, [RECEIPT]);
  });

  async function queued(action: string): Promise<void> {
    await query(`DELETE FROM apply_receipt WHERE id = $1`, [RECEIPT]);
    await query(
      `INSERT INTO apply_receipt (id, tenant_id, mapping_id, natural_key_hash, action, state)
       VALUES ($1, $2, $3, $4, $5, 'queued')`,
      [RECEIPT, TENANT, MAPPING, HASH, action],
    );
  }

  it.each(JOBS)('%s stores a fault of ours as our sentence, with one reference throughout', async (name, action, doing) => {
    for (const [what, error] of await faultsOfOurs()) {
      await queued(action);
      const { events, lines } = watch();
      thrown.error = error;
      const failed = await thrownBy(applyOneItem(jobThatThrows(name, doing) as never, pool(), payload));

      const row = await receiptRow();
      expect(row.state, what).toBe('failed');
      const said = OUR_SENTENCE(doing).exec(row.reason ?? '');
      expect(said, `${what}: ${row.reason}`).not.toBeNull();
      expect(row.reason, what).not.toMatch(OUR_WORDS);
      const reference = said![1]!;

      const logged = lines.filter((line) => line.includes(`[ref ${reference}]`));
      expect(logged, what).toHaveLength(1);
      expect(logged[0], what).toMatch(OUR_WORDS);
      expect(events, what).toEqual([
        expect.objectContaining({ event: `task.${name}.failed`, reference, tenantId: TENANT, mappingId: MAPPING }),
      ]);
      expect(failed.message, what).toContain(`Reference ${reference}.`);

      setAppEventSink(undefined);
      vi.restoreAllMocks();
    }
  });

  it.each(REFUSALS)('stores %s as before', async (_what, make) => {
    await queued('deletion');
    watch();
    const error = make();
    thrown.error = error;
    const failed = await thrownBy(applyOneItem(jobThatThrows('run-apply-deletion', 'removing the copy') as never, pool(), payload));
    const row = await receiptRow();
    expect(row.state).toBe('failed');
    expect(row.reason).toBe((error as Error).message);
    expect(failed).toBe(error);
  });
});
