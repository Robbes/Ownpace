// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SCAN WHOSE OWN DATABASE TIMED OUT (workplan 0182 T9, the owner's D5 (a);
 * found in the review of T6, #2292), against a real ledger.
 *
 * The owner's Finish check measures each data type on its own and lands the
 * report on its `verification_run`, which the Check page reads. A data type
 * whose measurement threw was landed NOT_VERIFIABLE with the error quoted, as
 * a target that could not be read. Most of what a scan reads is our own
 * database, though, and a statement of ours cancelled past its timeout landed
 * *"3 files item(s) were copied, but the target could not be read for this
 * domain: Failed query: select … params: …"*: the query and its parameters on
 * the report, and the new system blamed for it.
 *
 * Here Postgres cancels it for real. The scan's pool carries a
 * `statement_timeout`, and once the files target has been listed, a second
 * connection takes the item table, so the scan's next read of its own ledger
 * waits until Postgres cancels it. That lands our sentence with a reference,
 * the error in the log under it and the fault on the operator's log page; a
 * target that refuses lands as before, word for word. PGlite cannot stand in:
 * it has no `statement_timeout`, and the scan's ledger reader speaks
 * node-postgres (`tenantScopedDb`). The core rule is pinned read by read in
 * `packages/core/src/a-data-type-that-failed-on-our-side.unit.test.ts`.
 *
 * Runs against a Testcontainers Postgres (pnpm test:integration), in a
 * database of its own made from it and dropped after, so the table it takes
 * holds up no other test. The files target is stood in and nothing is
 * contacted. UUID family: 0182c900-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { inspect } from 'node:util';
import { Pool, type PoolClient } from 'pg';
import { sql } from 'drizzle-orm';
import { createPgDb, runMigrations } from '@openmig/ledger';
import {
  asMappingId,
  asTenantId,
  fileNaturalKeyHash,
  setAppEventSink,
  type AppEvent,
  type TargetEntry,
  type TargetReindexer,
  type VerificationResult,
} from '@openmig/shared';

const ADMIN_URL = process.env.TEST_DATABASE_URL;
if (!ADMIN_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

const P = '0182c900-e29b-41d4-a716-4466554400';
const TENANT = asTenantId(`${P}01`);
const CONNECTION = `${P}02`;
const SOURCE_MAILBOX = `${P}03`;
const TARGET_MAILBOX = `${P}04`;
const MAPPING = asMappingId(`${P}05`);
const RUN = `${P}06`;

const FILES = ['Documents/report.pdf', 'photo.jpg', 'notes.txt'];

/** How long a statement of the scan may run before Postgres cancels it. Every other one takes milliseconds. */
const STATEMENT_TIMEOUT_MS = 1_500;

/** What our database's error says: none of it is the person's to read. */
const OUR_WORDS = /Failed query|params:|statement timeout|natural_key_hash|"item"/;

/** The sentence a fault on our side is said in, for the files. */
const OUR_SENTENCE =
  /^Something went wrong checking the files — this is a fault on our side, not something your input caused\. Reference ([0-9a-f]{8}): mention it when you contact us\.$/;

/** What the files target does, set by each case: lists what was copied, or refuses. */
const target: { reindexer: TargetReindexer } = { reindexer: listing() };

// The scan's targets are built from the stored access; here the files target
// is stood in, and the scan reads it and our ledger as it always does.
vi.mock('@openmig/orchestration/build-reindexers', async (original) => ({
  ...(await original<typeof import('@openmig/orchestration/build-reindexers')>()),
  buildTargetReindexers: () =>
    Promise.resolve({ reindexers: { files: target.reindexer }, sourceSideCounts: {}, close: () => Promise.resolve() }),
}));

// The job opens its pools at import (openTaskPools) and refuses without either
// URL. Nothing connects through them: the scan is handed a pool of its own.
process.env.APP_DATABASE_URL ??= 'postgres://unused:unused@scan.test.invalid/none';
process.env.SYSTEM_DATABASE_URL ??= 'postgres://unused:unused@scan.test.invalid/none';

const { verifyForTheOwner } = await import('./run-verification.ts');

/** The database this file makes for itself, and drops. */
let dbName: string;
let db: ReturnType<typeof createPgDb>;
/** The scan's pool, whose statements Postgres cancels past the timeout. */
let scanPool: Pool;
/** The other connection, which takes the item table while the scan runs. */
let lockers: Pool;
let locker: PoolClient | undefined;

/** A files target that lists every copied file; `first` runs before its first listing. */
function listing(first?: () => Promise<void>): TargetReindexer {
  let listed = 0;
  return {
    async *listEntries(): AsyncIterable<TargetEntry> {
      listed += 1;
      if (listed === 1) await first?.();
      for (const [i, naturalKey] of FILES.entries()) yield { naturalKey, targetId: `t${i}`, mailboxId: 'files' };
    },
  } as unknown as TargetReindexer;
}

/** A files target whose listing refuses with `thrown`. */
function refusing(thrown: unknown): TargetReindexer {
  return {
    // eslint-disable-next-line require-yield -- a listing that fails before its first entry
    async *listEntries(): AsyncIterable<TargetEntry> {
      throw thrown;
    },
  } as unknown as TargetReindexer;
}

/**
 * Take the item table from the scan, on the other connection, until the case
 * ends: the scan's next read of its own ledger waits, and Postgres cancels it
 * at the timeout. Taken while the target is listed, so the reads before it,
 * the first count and the hashes the listing is matched against, have run.
 */
async function takeTheItems(): Promise<void> {
  locker = await lockers.connect();
  await locker.query('BEGIN');
  await locker.query('LOCK TABLE item IN ACCESS EXCLUSIVE MODE');
}

/** The events recorded and the lines written while the scan runs. */
function watch() {
  const events: AppEvent[] = [];
  setAppEventSink({ record: async (event) => void events.push(event) });
  const lines: string[] = [];
  // As the console prints them: an error with its causes.
  const keep = (...args: unknown[]) =>
    void lines.push(args.map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 8 }))).join(' '));
  vi.spyOn(console, 'error').mockImplementation(keep);
  vi.spyOn(console, 'warn').mockImplementation(keep);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  return { events, lines };
}

/** The files as the scan landed them, from the stored report. */
async function filesOnTheReport(): Promise<VerificationResult['files']> {
  const { rows } = await scanPool.query<{ state: string; report: Record<string, VerificationResult> | null }>(
    'SELECT state, report FROM verification_run WHERE id = $1',
    [RUN],
  );
  expect(rows[0]?.state).toBe('done');
  return rows[0]!.report![MAPPING]!.files;
}

const scan = () => verifyForTheOwner(scanPool, { tenantId: TENANT, mappingId: MAPPING, runId: RUN });

beforeAll(async () => {
  dbName = `scan_timed_out_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const admin = new Pool({ connectionString: ADMIN_URL });
  await admin.query(`CREATE DATABASE ${dbName}`);
  await admin.end();
  const own = new URL(ADMIN_URL);
  own.pathname = `/${dbName}`;
  const url = own.toString();
  await runMigrations({ connectionString: url, logger: () => {} });

  db = createPgDb(url);
  scanPool = new Pool({ connectionString: url, statement_timeout: STATEMENT_TIMEOUT_MS });
  lockers = new Pool({ connectionString: url, max: 1 });

  await db.execute(sql`
    INSERT INTO tenant (id, name, status) VALUES (${TENANT}, 'A scan that timed out', 'active')`);
  await db.execute(sql`
    INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
    VALUES (${CONNECTION}, ${TENANT}, 'source', 'imap', 'fixture', 'connected', '{}'::jsonb)`);
  await db.execute(sql`
    INSERT INTO mailbox (id, tenant_id, connection_id, kind, external_id)
    VALUES (${SOURCE_MAILBOX}, ${TENANT}, ${CONNECTION}, 'user', 'source'),
           (${TARGET_MAILBOX}, ${TENANT}, ${CONNECTION}, 'user', 'target')`);
  await db.execute(sql`
    INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status)
    VALUES (${MAPPING}, ${TENANT}, ${SOURCE_MAILBOX}, ${TARGET_MAILBOX}, 'mirror', 'active')`);
  await db.execute(sql`
    INSERT INTO scope_selection (tenant_id, mapping_id, domain, included)
    VALUES (${TENANT}, ${MAPPING}, 'file', true)`);
  // Three files a pass copied.
  for (const path of FILES) {
    await db.execute(sql`
      INSERT INTO item (tenant_id, mapping_id, domain, item_type, collection, natural_key, natural_key_hash,
                        size_bytes, status)
      VALUES (${TENANT}, ${MAPPING}, 'file', 'file', '/', ${path}, ${fileNaturalKeyHash(path)}, 10, 'copied')`);
  }
}, 120_000);

afterAll(async () => {
  await scanPool?.end();
  await lockers?.end();
  await db?.close();
  // Cleanup only: what this file ends on purpose is a statement, which Postgres cancels, never a
  // connection. The three pools' end() resolves once each has asked its connections to close, not
  // once they are closed, and a drop WITH (FORCE) ended any still on its way out; the scan's pool
  // or the lockers', neither with an 'error' listener, would then throw "terminating connection
  // due to administrator command" past every test (`docs/testing.md`, *Tests that failed on
  // timing*). Without FORCE, Postgres waits up to five seconds for each connection to end by
  // itself, and refuses the drop, failing this hook, when one was left open: a locker the
  // afterEach did not give back, say.
  const admin = new Pool({ connectionString: ADMIN_URL });
  await admin.query(`DROP DATABASE IF EXISTS ${dbName}`);
  await admin.end();
});

beforeEach(async () => {
  target.reindexer = listing();
  // The run the API opened, `running`, as the scan finds it.
  await db.execute(sql`DELETE FROM verification_run WHERE id = ${RUN}`);
  await db.execute(sql`
    INSERT INTO verification_run (id, tenant_id, mapping_id, state)
    VALUES (${RUN}, ${TENANT}, ${MAPPING}, 'running')`);
});

afterEach(async () => {
  // The item table back, whatever the case did.
  if (locker) {
    await locker.query('ROLLBACK');
    locker.release();
    locker = undefined;
  }
  setAppEventSink(undefined);
  vi.restoreAllMocks();
});

describe("the owner's Finish check, a data type at a time, on a real ledger", () => {
  it('checks the files when nothing fails', async () => {
    watch();
    await scan();

    const files = await filesOnTheReport();
    expect(files.status).toBe('PASS');
    expect(files.targetCount).toBe(FILES.length);
  });

  it('lands our own database timing out as our sentence, with a reference the log and the event carry', async () => {
    const { events, lines } = watch();
    target.reindexer = listing(takeTheItems);

    await scan();

    const files = await filesOnTheReport();
    expect(files.status).toBe('NOT_VERIFIABLE');
    expect(files.sourceCount).toBe(FILES.length);
    expect(files.issues).toHaveLength(1);
    const [issue] = files.issues;
    expect(issue!.id).toBe('FAULT_ON_OUR_SIDE_files');
    expect(issue!.severity).toBe('ERROR');
    expect(issue!.message).not.toMatch(OUR_WORDS);
    const said = OUR_SENTENCE.exec(issue!.message);
    expect(said, issue!.message).not.toBeNull();
    const reference = said![1]!;

    // The error itself, in the log under that reference: Drizzle's failed
    // query, and Postgres's own words for the cancel under it.
    const logged = lines.filter((line) => line.includes(`[ref ${reference}]`));
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatch(/Failed query/);
    expect(logged[0]).toMatch(/canceling statement due to statement timeout/);
    expect(logged[0]).toMatch(/57014/);
    // The fault on the operator's log page, under the same reference, filed
    // as a fault of ours (workplan 0182 T10).
    expect(events).toEqual([
      {
        level: 'error',
        event: 'verification.files.failed',
        reference,
        tenantId: TENANT,
        mappingId: MAPPING,
        category: 'fault_on_our_side',
      },
    ]);
  });

  it('lands a target that refuses as before, word for word, and records nothing', async () => {
    const { events, lines } = watch();
    target.reindexer = refusing(new Error('PROPFIND on / failed with status 401: Unauthorized'));

    await scan();

    const files = await filesOnTheReport();
    expect(files.status).toBe('NOT_VERIFIABLE');
    expect(files.issues).toEqual([
      {
        id: 'TARGET_UNREAD_files',
        severity: 'ERROR',
        message:
          '3 files item(s) were copied, but the target could not be read for this domain: PROPFIND on / failed ' +
          'with status 401: Unauthorized. Cutover is blocked: their completeness is unknown.',
      },
    ]);
    expect(lines.filter((line) => line.includes('[ref '))).toEqual([]);
    expect(events).toEqual([]);
  });
});
