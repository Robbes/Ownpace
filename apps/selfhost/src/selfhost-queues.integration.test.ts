// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The appliance's queues, against a real ledger (workplan 0030 T3's recorded
 * gap, closed).
 *
 * Every appliance test so far runs on PGlite, whose SINGLE connection means a
 * test cannot seed rows around the running server — so the queue endpoints
 * have only ever been proven empty, and the claim that the digest "counts
 * what the screens count" rested on both paths calling `summariseQueues` and
 * on reading the endpoint code. Postgres has no such limit: this boots the
 * appliance against the Testcontainers database, seeds real rows beside it,
 * and holds the two to each other.
 *
 * The property under test is not "the SQL works" — the ledger's own suite
 * owns that. It is that **the number in the email and the number on the page
 * are the same number**. A digest that says four things are waiting, pointing
 * at a queue that shows three, sends the owner hunting for an item that does
 * not exist, and the next digest they get goes unread.
 *
 * UUID namespace 5e1f for this file.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Client, Pool } from 'pg';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

import { createPgDb, PgLedger, PgDecisionStore } from '@openmig/ledger';
import {
  DECISION_EFFECTS,
  asTenantId,
  asMappingId,
  MAX_ITEM_ATTEMPTS,
  NO_SUCH_MIGRATION_HERE,
  wantsAttention,
} from '@openmig/shared';
import { start, type SelfhostHandle } from './index.ts';
import { giveAppUserItsPasswordBack } from './__tests__/app-user-password-fixture.ts';
import { uuidFromString } from './config-dir.ts';
import { collectAttention } from './digest-collect.ts';
import { APPLIANCE_BODY_LIMIT_BYTES } from './request-body.ts';

/**
 * Temp directories this file makes, and the removal that used to be missing.
 *
 * See the sweep in workplan 0099: `mkdtempSync` with no matching `rmSync`
 * leaks for the lifetime of the machine, a PGlite data directory is 41MB, and
 * the suite was measured leaking 322MB per run after quietly accumulating
 * 29GB and filling the disk of the box running it. `unit-tests` runs on the
 * SELF-HOSTED runner for pushes to main — the same machine the managed stack
 * needs ~15GB free on.
 *
 * Registered rather than removed at each call site, so a new test here cannot
 * forget.
 */
const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}
afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});


const ADMIN_URL = process.env.TEST_DATABASE_URL;
if (!ADMIN_URL) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Integration tests require Testcontainers to be running. ' +
      'Run: pnpm test:integration',
  );
}

/**
 * This test gets its OWN database, for the same reason `migrate.integration`
 * does: the shared test database is prepared by the global setup, which
 * executes the migration files directly and never records them in
 * `schema_migrations`. The appliance migrates itself at startup (that IS the
 * appliance's contract — it owns its database and brings it up to date), so
 * pointed at the shared one it would find no recorded versions, re-apply
 * `0001_baseline.sql` onto a schema that already exists, and fail on
 * `relation "audit_log" already exists`.
 *
 * A fresh database is also the truer test: this is what an appliance actually
 * boots against.
 */
const DB_NAME = `selfhost_queues_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const dbUrl = new URL(ADMIN_URL);
dbUrl.pathname = `/${DB_NAME}`;
const PG_CONNECTION_STRING = dbUrl.toString();

const TENANT_ID = '5e1f0000-e29b-41d4-a716-446655440001';
const MAPPING_ID = '5e1f0000-e29b-41d4-a716-446655440002';

// The appliance derives its ledger mapping id from the config deterministically
// — imported rather than reimplemented, so this test cannot drift from the id
// the appliance will actually choose.
const LEDGER_MAPPING_ID = uuidFromString(`${TENANT_ID}:mapping:${MAPPING_ID}`);

let handle: SelfhostHandle;
let pool: Pool;
let base: string;
// One db for the whole file: `createPgDb` opens a pool, and opening a fresh
// one per assertion would leave connections behind for the rest of the
// integration suite to run out of.
let ledger: PgLedger;
let decisions: PgDecisionStore;
/** Kept so it can be CLOSED before the database is dropped — see afterAll. */
let db: ReturnType<typeof createPgDb>;

/** The queue envelopes, as far as this test reads them. */
interface QueueBody {
  readonly [mappingId: string]: {
    readonly confirmed?: { naturalKeyHash: string; acknowledgedAt?: string }[];
    readonly open?: { to: string; toNaturalKeyHash?: string }[];
    readonly acknowledged?: unknown[];
    readonly needsDecision?: { lastError: string }[];
    readonly retrying?: unknown[];
    readonly sourceKind?: string;
    readonly targetKind?: string;
  };
}

const getQueue = async (path: string): Promise<QueueBody> =>
  (await (await fetch(`${base}${path}`)).json()) as QueueBody;

/** Seed one item row in whatever state the queue under test needs. */
async function seedItem(fields: {
  key: string;
  collection?: string;
  status?: string;
  attemptCount?: number;
  lastError?: string;
  deletionReportedAt?: string | null;
  deletionAcknowledgedAt?: string | null;
  movedToCollection?: string | null;
  movedToNaturalKeyHash?: string | null;
  moveAcknowledgedAt?: string | null;
}): Promise<void> {
  await pool.query(
    `INSERT INTO item (
       tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash,
       status, attempt_count, last_error,
       deletion_reported_at, deletion_acknowledged_at,
       moved_to_collection, moved_to_natural_key_hash, move_acknowledged_at, moved_recorded_at
     ) VALUES ($1, $2, 'email', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, CASE WHEN $11::text IS NOT NULL THEN now() END)`,
    [
      TENANT_ID,
      LEDGER_MAPPING_ID,
      fields.collection ?? 'INBOX',
      fields.key,
      createHash('sha256').update(fields.key).digest('hex'),
      fields.status ?? 'copied',
      fields.attemptCount ?? 0,
      fields.lastError ?? null,
      fields.deletionReportedAt ?? null,
      fields.deletionAcknowledgedAt ?? null,
      fields.movedToCollection ?? null,
      fields.movedToNaturalKeyHash ?? null,
      fields.moveAcknowledgedAt ?? null,
    ],
  );
}

beforeAll(async () => {
  const admin = new Pool({ connectionString: ADMIN_URL });
  try {
    await admin.query(`CREATE DATABASE ${DB_NAME}`);
  } finally {
    await admin.end();
  }

  pool = new Pool({ connectionString: PG_CONNECTION_STRING });
  db = createPgDb(PG_CONNECTION_STRING);
  ledger = new PgLedger(db);
  decisions = new PgDecisionStore(db);

  const configDir = tempDir('ownpace-queues-cfg-');
  writeFileSync(
    join(configDir, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT_ID,
      mappingId: MAPPING_ID,
      // 31 February: a valid cron that never fires. Nothing may sync during
      // this test — the rows under test are the ones seeded below.
      schedule: { cron: '0 5 31 2 *' },
      source: {
        type: 'imap-oauth2',
        host: '127.0.0.1',
        port: 1,
        user: 'nobody@invalid',
        auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
      },
      target: {
        type: 'jmap',
        baseUrl: 'http://127.0.0.1:1',
        user: 'nobody@invalid',
        auth: { kind: 'basic', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
      },
      domains: {},
    }),
  );

  handle = await start({
    persistence: 'postgres',
    databaseUrl: PG_CONNECTION_STRING,
    configDir,
    port: 0,
    host: '127.0.0.1',
  });
  base = `http://127.0.0.1:${handle.port}`;

  // No cleanup needed before seeding: the database was created empty a few
  // lines above, and the appliance's own startup is the only thing that has
  // written to it.
  //
  // Three items, one per queue, plus one that must NOT appear in any of them.
  await seedItem({
    key: '<deletion-waiting@test>',
    deletionReportedAt: new Date().toISOString(),
  });
  await seedItem({
    key: '<deletion-answered@test>',
    deletionReportedAt: new Date().toISOString(),
    deletionAcknowledgedAt: new Date().toISOString(),
  });
  await seedItem({ key: '<move-waiting@test>', movedToCollection: 'Archive' });
  // A RELOCATION (ADR-0030): the key changed too, which is what makes it
  // applicable. Seeded beside the ordinary move so the endpoint has to tell
  // them apart rather than answering the same shape for both.
  await seedItem({
    key: '<relocation-waiting@test>',
    movedToCollection: 'INBOX',
    movedToNaturalKeyHash: 'the-new-key-hash',
  });
  await seedItem({
    key: '<move-answered@test>',
    movedToCollection: 'Archive',
    moveAcknowledgedAt: new Date().toISOString(),
  });
  await seedItem({
    key: '<failure-needing-a-person@test>',
    status: 'failed',
    attemptCount: MAX_ITEM_ATTEMPTS,
    lastError: 'the server said: 552 message too large',
  });
  await seedItem({
    key: '<failure-still-retrying@test>',
    status: 'failed',
    attemptCount: 1,
    lastError: 'temporary failure',
  });
  // A perfectly ordinary migrated item: it belongs in no queue at all.
  await seedItem({ key: '<quiet@test>' });
}, 180_000);

afterAll(async () => {
  // CLOSE every pool of ours before the drop, rather than relying on the
  // terminate below to do it. `pg_terminate_backend` against a live pool makes
  // its client emit `terminating connection due to administrator command`
  // with nobody listening, and vitest fails the run on the unhandled error
  // even when every test passed — which is exactly what happened on the first
  // green run of this file.
  await handle?.stop(); // ends the appliance's own pool
  await db?.close();
  await pool?.end();
  // The appliance cleared app_user's password on this shared server at its start.
  await giveAppUserItsPasswordBack(ADMIN_URL);

  // Drop the whole database rather than the rows: nothing else in the suite
  // shares it. Cleanup only, with no terminate before it any more. Closing the
  // pools first was not enough: a pool's end() resolves once it has asked its
  // connections to close, not once they are closed, so the terminate that
  // stood here "as a backstop" could still find one of ours on its way out and
  // end it, with the same unhandled error as above (`docs/testing.md`, *Tests
  // that failed on timing*). The drop alone waits up to five seconds for each
  // connection to end by itself, and refuses, failing this hook, when one
  // outlived its owner: a leak is named rather than cut.
  const cleanup = new Pool({ connectionString: ADMIN_URL });
  try {
    await cleanup.query(`DROP DATABASE IF EXISTS ${DB_NAME}`);
  } finally {
    await cleanup.end();
  }
});

describe('the queue endpoints see the real rows', () => {
  it('lists a confirmed deletion as waiting, and an answered one as not', async () => {
    const queue = (await getQueue('/deletions'))[MAPPING_ID];

    expect(queue?.confirmed).toHaveLength(1);
    expect(queue?.confirmed?.[0]?.naturalKeyHash).toBeDefined();
    // Answered means answered: it is history, not work.
    expect(queue?.confirmed?.[0]?.acknowledgedAt).toBeUndefined();
  });

  it('splits moves into open and acknowledged', async () => {
    const queue = (await getQueue('/moves'))[MAPPING_ID];

    expect(queue?.open).toHaveLength(2);
    expect(queue?.acknowledged).toHaveLength(1);
    // The queue has to say WHERE, or "1 item moved" is not something anyone
    // can act on.
    expect(queue?.open?.map((m) => m.to)).toContain('Archive');
  });

  it('carries the arrival KEY for a relocation, and omits it for a plain move', async () => {
    // Proven against the real column rather than the in-memory fake: this
    // field is what the UI uses to decide whether to offer a destructive
    // button, and a select that forgot it would silently hide the action
    // (ADR-0030). The fake and the SQL disagreeing is not hypothetical here —
    // it is how the moves queue's ORDER BY bug was found.
    const queue = (await getQueue('/moves'))[MAPPING_ID];

    const relocation = queue?.open?.find((m) => m.toNaturalKeyHash !== undefined);
    expect(relocation?.toNaturalKeyHash).toBe('the-new-key-hash');
    // And the ordinary move must NOT acquire one.
    const plain = queue?.open?.find((m) => m.to === 'Archive');
    expect(plain?.toNaturalKeyHash).toBeUndefined();
  });

  it('splits failures into the ones that want a person and the ones still trying', async () => {
    const queue = (await getQueue('/failures'))[MAPPING_ID];

    expect(queue?.needsDecision).toHaveLength(1);
    expect(queue?.retrying).toHaveLength(1);
    // The server's own words, carried through rather than summarised.
    expect(queue?.needsDecision?.[0]?.lastError).toBe('the server said: 552 message too large');
  });

  it("names the mapping's source, which the page chooses a remedy by (workplan 0150 D9)", async () => {
    // The mapping's own `source.type`. A Dropbox migration's Paper docs are
    // `policy_refused`, and without its source the page would give them
    // Drive's sentence, which names a setting Dropbox does not have.
    const queue = (await getQueue('/failures'))[MAPPING_ID];
    expect(queue?.sourceKind).toBe('imap-oauth2');
    // And its destination's (workplan 0160, T2b), by the same rule.
    expect(queue?.targetKind).toBe('jmap');
  });
});

/**
 * An answered row says which answer it was (workplan 0159 §6 item 6).
 *
 * The ledger closes an entry the same way for a keep and for an apply, so the
 * page could not say which, and a tester who pressed *Delete it here too*
 * found the row under *Already decided* with no word on what happened. The
 * queue now says it per row (`decided`), from the real writes: a keep, a
 * removal, and the removal of a renamed item's old copy, which Deletions must
 * not call deleted.
 *
 * Its own rows, removed again after, so the counts the digest tests below
 * hold stay the eight rows seeded above.
 */
describe('an answered row says which answer it was', () => {
  const hashOf = (key: string): string => createHash('sha256').update(key).digest('hex');
  const KEYS = [
    '<decided-kept@test>',
    '<decided-deleted@test>',
    '<decided-moved@test>',
    '<decided-moved-new@test>',
    '<decided-left@test>',
  ];
  const tenant = asTenantId(TENANT_ID);
  const mapping = asMappingId(LEDGER_MAPPING_ID);

  beforeAll(async () => {
    const now = new Date().toISOString();
    await seedItem({ key: '<decided-kept@test>', deletionReportedAt: now });
    await seedItem({ key: '<decided-deleted@test>', deletionReportedAt: now });
    // A renamed item, also reported gone under its old name: in both queues.
    await seedItem({
      key: '<decided-moved@test>',
      deletionReportedAt: now,
      movedToCollection: 'INBOX',
      movedToNaturalKeyHash: hashOf('<decided-moved-new@test>'),
    });
    await seedItem({ key: '<decided-moved-new@test>' });
    await pool.query(
      `UPDATE item SET content_hash = 'same-bytes' WHERE tenant_id = $1 AND natural_key = ANY($2)`,
      [TENANT_ID, ['<decided-moved@test>', '<decided-moved-new@test>']],
    );
    await seedItem({ key: '<decided-left@test>', movedToCollection: 'Archive' });

    expect(await ledger.resolveDeletion(tenant, mapping, hashOf('<decided-kept@test>'), 'keep')).toBe(true);
    expect(await ledger.applyDeletion(tenant, mapping, 'email', hashOf('<decided-deleted@test>'))).toBe(true);
    expect(await ledger.applyRelocation(tenant, mapping, 'email', hashOf('<decided-moved@test>'))).toBe(true);
    expect(await ledger.resolveMove(tenant, mapping, hashOf('<decided-left@test>'), 'keep')).toBe(true);
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM item WHERE tenant_id = $1 AND natural_key = ANY($2)`, [TENANT_ID, KEYS]);
  });

  /** The decided rows of one queue, as `decided` by their key. */
  const decidedOn = async (path: string): Promise<Record<string, string | undefined>> => {
    const rows = ((await getQueue(path))[MAPPING_ID]?.acknowledged ?? []) as {
      naturalKeyHash: string;
      decided?: string;
    }[];
    return Object.fromEntries(rows.map((r) => [r.naturalKeyHash, r.decided]));
  };

  it('Deletions says kept, applied, or relocated for a renamed item', async () => {
    const decided = await decidedOn('/deletions');
    expect(decided[hashOf('<decided-kept@test>')]).toBe('kept');
    expect(decided[hashOf('<decided-deleted@test>')]).toBe('applied');
    expect(decided[hashOf('<decided-moved@test>')]).toBe('relocated');
    // The row seeded answered above, by hand: acknowledged, never removed.
    expect(decided[hashOf('<deletion-answered@test>')]).toBe('kept');
  });

  it('Moves says kept, or applied when the old copy was removed', async () => {
    const decided = await decidedOn('/moves');
    expect(decided[hashOf('<decided-left@test>')]).toBe('kept');
    expect(decided[hashOf('<decided-moved@test>')]).toBe('applied');
    expect(decided[hashOf('<move-answered@test>')]).toBe('kept');
  });
});

describe('the digest counts what the screens count', () => {
  /** The collector, wired the way the appliance wires it. */
  async function collect() {
    return collectAttention({
      mappings: [{ mappingId: MAPPING_ID, tenantId: TENANT_ID }],
      status: async () => 'shadow',
      listDeletions: () =>
        ledger.listDeletions(asTenantId(TENANT_ID), asMappingId(LEDGER_MAPPING_ID)),
      listMoves: () => ledger.listMoves(asTenantId(TENANT_ID), asMappingId(LEDGER_MAPPING_ID)),
      listFailures: () =>
        ledger.listFailures(asTenantId(TENANT_ID), asMappingId(LEDGER_MAPPING_ID)),
      countAutoApplied: async () => 0,
      countSharing: async () => ({ open: 0, listEmpty: false }),
      countPendingDecisions: async (tenantId) =>
        (await decisions.list(asTenantId(tenantId), { status: 'pending' })).length,
    });
  }

  it('reports exactly the numbers the three endpoints show', async () => {
    const [deletions, moves, failures] = await Promise.all([
      getQueue('/deletions'),
      getQueue('/moves'),
      getQueue('/failures'),
    ]);
    const [attention] = await collect();

    // The whole point of the shared `summariseQueues`, proven here against
    // live rows rather than inferred from both callers using it.
    expect(attention?.deletionsWaiting).toBe(deletions[MAPPING_ID]?.confirmed?.length);
    expect(attention?.movesWaiting).toBe(moves[MAPPING_ID]?.open?.length);
    expect(attention?.failuresWaiting).toBe(failures[MAPPING_ID]?.needsDecision?.length);
  });

  it('does not count the answered, the retrying or the quiet', async () => {
    const [attention] = await collect();
    // Eight rows are seeded; exactly four of them are waiting on a person —
    // two of those in the moves queue, one an ordinary move and one a
    // relocation.
    expect(attention).toMatchObject({
      deletionsWaiting: 1,
      movesWaiting: 2,
      failuresWaiting: 1,
    });
    expect(wantsAttention(attention!)).toBe(true);
  });

  it('reports no blind spots when every queue could be read', async () => {
    const [attention] = await collect();
    expect(attention?.blindSpots).toBeUndefined();
  });
});

describe('the decision queue', () => {
  it('is served, and counted once, against the same database', async () => {
    await decisions.raise({
      tenantId: asTenantId(TENANT_ID),
      category: 'new_mailbox',
      subjectKey: 'nieuw@example.nl',
      summary: 'A mailbox exists on the source that no mapping covers.',
      proposedDefault: 'create a mapping',
    });

    const body = (await (await fetch(`${base}/decisions`)).json()) as {
      decisions: { summary: string }[];
    };
    expect(body.decisions).toHaveLength(1);
    // Verbatim: the detector's own sentence, not a reworded one.
    expect(body.decisions[0]?.summary).toBe(
      'A mailbox exists on the source that no mapping covers.',
    );
  });

  it('says a new mailbox’s answer is only recorded', async () => {
    // *Noted, I will handle it* starts no migration and changes none, so
    // the line under the row must not say the migration acts on it (the
    // owner, 2026-10-18). The same words as managed (ADR-0026).
    const { decision } = await decisions.raise({
      tenantId: asTenantId(TENANT_ID),
      category: 'new_mailbox',
      subjectKey: 'genoteerd@example.nl',
      summary: 'genoteerd@example.nl is on the old system, and no migration covers it.',
      proposedDefault: 'Noted, I will handle it',
    });

    const res = await fetch(`${base}/decisions/${decision.id}/resolve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ resolution: { action: 'accept_default' } }),
    });
    expect(res.status).toBe(200);
    // The same pair as managed (ADR-0026): English as `effect`, Dutch as
    // `effectNl` (workplan 0159 §6 item 12).
    expect(await res.json()).toMatchObject({
      effect: DECISION_EFFECTS.recorded.en,
      effectNl: DECISION_EFFECTS.recorded.nl,
    });
  });

  it('says what setting a decision aside did, in English and in Dutch', async () => {
    const { decision } = await decisions.raise({
      tenantId: asTenantId(TENANT_ID),
      category: 'new_mailbox',
      subjectKey: 'terzijde@example.nl',
      summary: 'terzijde@example.nl is on the old system, and no migration covers it.',
      proposedDefault: 'Noted, I will handle it',
    });

    const res = await fetch(`${base}/decisions/${decision.id}/dismiss`, { method: 'POST' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      status: 'dismissed',
      effect: DECISION_EFFECTS.dismissed.en,
      effectNl: DECISION_EFFECTS.dismissed.nl,
    });
  });

  it('refuses an answer over 100 kB, and the question stays open', async () => {
    // The appliance reads a body itself, up to the 100 kB that the API's
    // parsers take (`request-body.ts`). Refused before it is acted on: the row
    // is as it was, and the same answer without the padding is taken.
    const { decision } = await decisions.raise({
      tenantId: asTenantId(TENANT_ID),
      category: 'new_mailbox',
      subjectKey: 'te-groot@example.nl',
      summary: 'te-groot@example.nl is on the old system, and no migration covers it.',
      proposedDefault: 'Noted, I will handle it',
    });
    const answer = (padding: string) =>
      fetch(`${base}/decisions/${decision.id}/resolve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ resolution: { action: 'accept_default' }, padding }),
      });
    const status = async () =>
      (await pool.query<{ status: string }>('SELECT status FROM decision WHERE id = $1', [decision.id])).rows[0]?.status;

    expect((await answer('x'.repeat(APPLIANCE_BODY_LIMIT_BYTES))).status).toBe(413);
    expect(await status()).toBe('pending');

    expect((await answer('')).status).toBe(200);
    expect(await status()).toBe('resolved');
  });

  /**
   * The one category whose answer CHANGES something (workplan 0028 T3).
   *
   * Proved here rather than in `decisions-routes.unit.test.ts` for the reason
   * that file records: PGlite's single connection cannot seed a group beside
   * a running appliance. Postgres can, so the round trip belongs here — and
   * it has to be a round trip, because a decision that closes and leaves the
   * ledger untouched is exactly the dead surface 0026 spent a day deleting.
   */
  it('writes the pattern an operator chose back to the discovered group', async () => {
    const conn = await pool.query(
      `INSERT INTO connection (tenant_id, role, kind, display_name, config, status)
       VALUES ($1, 'source', 'o365', 'Source', '{}', 'connected') RETURNING id`,
      [TENANT_ID],
    );
    await pool.query(
      `INSERT INTO group_def (tenant_id, source_connection_id, address, members)
       VALUES ($1, $2, 'sales@example.nl', '[]')`,
      [TENANT_ID, conn.rows[0].id],
    );
    const { decision } = await decisions.raise({
      tenantId: asTenantId(TENANT_ID),
      category: 'shared_address_pattern',
      subjectKey: 'sales@example.nl',
      summary: 'Shared mailbox, or a distribution list?',
    });

    const res = await fetch(`${base}/decisions/${decision.id}/resolve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        resolution: { action: 'set_shared_address_pattern', pattern: 'shared_s' },
      }),
    });
    expect(res.status).toBe(200);
    // The one answer the migration acts on, and the one effect that says so.
    expect(await res.json()).toMatchObject({
      effect: DECISION_EFFECTS.resolved.en,
      effectNl: DECISION_EFFECTS.resolved.nl,
    });

    const { rows } = await pool.query(
      `SELECT pattern FROM group_def WHERE tenant_id = $1 AND address = 'sales@example.nl'`,
      [TENANT_ID],
    );
    expect(rows[0].pattern).toBe('shared_s');
  });

  it('serves the discovered addresses under the same shape as managed', async () => {
    // 0027 T4. Written here for the same reason as the answer round trips:
    // the rows have to exist beside a running appliance, which PGlite cannot
    // do. The shape is ADR-0026's — one operating UI reads both editions.
    const res = await fetch(`${base}/shared-addresses`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { addresses: { address: string; pattern?: string }[] };
    expect(body.addresses.map((a) => a.address)).toContain('sales@example.nl');
  });

  it('leaves the group alone when the answer names no pattern', async () => {
    const conn = await pool.query(
      `INSERT INTO connection (tenant_id, role, kind, display_name, config, status)
       VALUES ($1, 'source', 'o365', 'Other source', '{}', 'connected') RETURNING id`,
      [TENANT_ID],
    );
    await pool.query(
      `INSERT INTO group_def (tenant_id, source_connection_id, address, members)
       VALUES ($1, $2, 'vague@example.nl', '[]')`,
      [TENANT_ID, conn.rows[0].id],
    );
    const { decision } = await decisions.raise({
      tenantId: asTenantId(TENANT_ID),
      category: 'shared_address_pattern',
      subjectKey: 'vague@example.nl',
      summary: 'Shared mailbox, or a distribution list?',
    });

    const res = await fetch(`${base}/decisions/${decision.id}/resolve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ resolution: { action: 'accept_default' } }),
    });
    expect(res.status).toBe(200);
    // Nothing was written, so the answer does not claim the migration acts on it.
    // The same pair as managed (ADR-0026): English as `effect`, Dutch as
    // `effectNl` (workplan 0159 §6 item 12).
    expect(await res.json()).toMatchObject({
      effect: DECISION_EFFECTS.recorded.en,
      effectNl: DECISION_EFFECTS.recorded.nl,
    });

    // Recording a pattern nobody chose is worse than leaving it open.
    const { rows } = await pool.query(
      `SELECT pattern FROM group_def WHERE tenant_id = $1 AND address = 'vague@example.nl'`,
      [TENANT_ID],
    );
    expect(rows[0].pattern).toBeNull();
  });
});

/**
 * ONE PRESS OVER A GROUP, ON THE EDITION WITH NOBODY TO PHONE.
 *
 * The managed API grew `POST /migrations/:id/failures` after a non-recursive
 * MKCOL left 82 items parked for a defect that no longer existed (the fix
 * lands, the parking does not lift). One React bundle serves both editions, so
 * the appliance answers the same press — and its owner is the person who
 * CANNOT ask somebody to run SQL against the ledger for them, which makes this
 * the edition that needs it most.
 *
 * Asserted here rather than by reading the file, because the two halves that
 * can silently go missing are the narrowing refusal and the CURSOR CLEAR, and
 * neither is visible in a route's existence.
 *
 * Seeded in the `file` domain with its own wording, so the email rows the
 * earlier describes count are provably untouched.
 */
describe('the appliance answers one decision over a group', () => {
  const KEYS = ['grp-a', 'grp-b', 'grp-c'];
  const WORDING = 'MKCOL 404 on the parent collection';

  async function seedFileFailures(): Promise<void> {
    for (const key of KEYS) {
      await pool.query(
        `INSERT INTO item (
           tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash,
           status, attempt_count, last_error
         ) VALUES ($1, $2, 'file', '/Documents/Sub', $3, $3, 'failed', $4, $5)
         ON CONFLICT DO NOTHING`,
        [TENANT_ID, LEDGER_MAPPING_ID, key, MAX_ITEM_ATTEMPTS, WORDING],
      );
    }
    await pool.query(
      `INSERT INTO cursor (tenant_id, mapping_id, folder_path, cursor_value)
       VALUES ($1, $2, '/remote.php/dav/files/admin/', 'full-listing:/')
       ON CONFLICT (tenant_id, mapping_id, folder_path) DO UPDATE SET cursor_value = 'full-listing:/'`,
      [TENANT_ID, LEDGER_MAPPING_ID],
    );
  }

  const press = (body: unknown) =>
    fetch(`${base}/mappings/${MAPPING_ID}/failures`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  const attemptsFor = async (key: string): Promise<number> => {
    const { rows } = await pool.query<{ attempt_count: number }>(
      `SELECT attempt_count FROM item WHERE tenant_id = $1 AND natural_key = $2`,
      [TENANT_ID, key],
    );
    return rows[0]?.attempt_count ?? -1;
  };

  /** How many collections have a cursor of their own. One that starts over keeps what it had under another key (0092 T45). */
  const cursors = async (): Promise<number> => {
    const { rows } = await pool.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM cursor WHERE tenant_id = $1 AND left(folder_path, 1) <> chr(1)`,
      [TENANT_ID],
    );
    return Number(rows[0]?.n ?? '0');
  };

  it('refuses a press that narrows on nothing, and keeps the cursors', async () => {
    await seedFileFailures();

    const res = await press({ action: 'retry' });

    expect(res.status).toBe(400);
    // In the one shape (workplan 0182 T4): the API's code, and the sentence
    // that was `error` with what was its hint after it.
    const body = (await res.json()) as { error: string; message: string };
    expect(body.error).toBe('match_required');
    expect(body.message).toContain('has to say WHICH failures it is for. Send a domain');
    expect(await attemptsFor('grp-a')).toBe(MAX_ITEM_ATTEMPTS);
    expect(await cursors()).toBe(1);
  });

  it('retries the group, zeroes the attempts, and has every collection start over', async () => {
    await seedFileFailures();

    const res = await press({ action: 'retry', domain: 'file', errorContains: 'MKCOL' });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { matched: number; effect: string };
    expect(body.matched).toBe(KEYS.length);
    for (const key of KEYS) expect(await attemptsFor(key)).toBe(0);
    // Retry is TWO things. This is the half hand-written SQL always missed.
    expect(await cursors()).toBe(0);
  });

  it('narrows on the domain ALONE — a press for files never reaches mail', async () => {
    // Pressed with a domain and NO substring, which is the only shape in which
    // a dropped domain clause shows: with a substring as well, a widened match
    // still happens to exclude the mail rows because their wording differs,
    // and the guard passes over a bug. The two mail failures below carry
    // '552 message too large' and 'temporary failure'; both would be retried
    // if this press matched on nothing.
    await pool.query(
      `UPDATE item SET attempt_count = $2
        WHERE tenant_id = $1 AND domain = 'file' AND status = 'failed'`,
      [TENANT_ID, MAX_ITEM_ATTEMPTS],
    );

    const res = await press({ action: 'retry', domain: 'file' });

    expect(res.status).toBe(200);
    expect(((await res.json()) as { matched: number }).matched).toBe(KEYS.length);
    for (const key of KEYS) expect(await attemptsFor(key)).toBe(0);
    const { rows } = await pool.query<{ attempt_count: number }>(
      `SELECT attempt_count FROM item
        WHERE tenant_id = $1 AND domain = 'email' AND status = 'failed'
        ORDER BY natural_key`,
      [TENANT_ID],
    );
    expect(rows.map((r) => r.attempt_count)).toEqual([MAX_ITEM_ATTEMPTS, 1]);
  });

  it('left the mail failures exactly where they were', async () => {
    // The narrowing is not decoration: a press that widened to the whole queue
    // would have retried the two mail failures the earlier describes assert
    // on, and the only sign would be those tests failing in some other file
    // order. Read as attempt counts rather than queue lengths, because the
    // retried file rows legitimately join `retrying` and would mask it.
    const { rows } = await pool.query<{ natural_key: string; attempt_count: number }>(
      `SELECT natural_key, attempt_count FROM item
        WHERE tenant_id = $1 AND domain = 'email' AND status = 'failed'
        ORDER BY natural_key`,
      [TENANT_ID],
    );
    expect(rows).toEqual([
      { natural_key: '<failure-needing-a-person@test>', attempt_count: MAX_ITEM_ATTEMPTS },
      { natural_key: '<failure-still-retrying@test>', attempt_count: 1 },
    ]);
  });

  it('answers 404 for a mapping the config directory does not carry', async () => {
    const res = await fetch(`${base}/mappings/5e1f0000-e29b-41d4-a716-4466554409ff/failures`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'retry', domain: 'file' }),
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: 'migration_not_found',
      message: NO_SUCH_MIGRATION_HERE.en,
      messageNl: NO_SUCH_MIGRATION_HERE.nl,
    });
  });
});

/**
 * WHAT THE LIST OF STEPS IS TOLD ON THE APPLIANCE (workplan 0189 T1, F22; the
 * owner, 2026-12-29): whether a read-back has finished, on `/status`, and
 * whether the sharing checklist has a row at all, on `/attention`. The managed
 * twin is `what-the-step-list-is-told.integration.test.ts`.
 */
describe('what the list of steps before a switch is told', () => {
  const status = async () => {
    const said = (await (await fetch(`${base}/status`)).json()) as { mappings: Array<Record<string, unknown>> };
    return said.mappings.find((m) => m.mappingId === MAPPING_ID)!;
  };
  const leaveARun = (stats: object) =>
    pool.query(
      `INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, stats, started_at, finished_at)
       VALUES ($1, $2, 'confirm', 'manual', 'succeeded', $3, now(), now())`,
      [TENANT_ID, LEDGER_MAPPING_ID, JSON.stringify(stats)],
    );

  it('a read-back that finished, and not one that goes on in a next part', async () => {
    try {
      expect(await status()).not.toHaveProperty('readBack');
      const part = { id: 'one', since: '2026-12-29T08:00:00.000Z', before: 0 };
      await leaveARun({ readBack: { ...part, continues: true } });
      expect(await status()).not.toHaveProperty('readBack');
      await leaveARun({ readBack: { ...part, before: 4 } });
      expect(await status()).toMatchObject({ readBack: true });
    } finally {
      await pool.query(`DELETE FROM run WHERE mapping_id = $1 AND kind = 'confirm'`, [LEDGER_MAPPING_ID]);
    }
  });

  it('a sharing checklist nobody read yet', async () => {
    const said = (await (await fetch(`${base}/attention?all=true`)).json()) as { mappings: unknown[] };
    expect(said.mappings).toEqual([
      expect.objectContaining({ mappingId: MAPPING_ID, sharingOpen: 0, sharingListEmpty: true }),
    ]);
  });
});

/**
 * A FINISHED MIGRATION'S OPEN SHARES (ADR-0032; workplan 0006 AI).
 *
 * They are worked after finishing, and *Attention* is where the owner is told
 * of them. The page read each status twice until 2026-12-24, once for what goes
 * on and once for what is finished, and a finished migration whose second read
 * failed was in neither list: its open shares were nowhere, with nothing said.
 *
 * Last in this file: finishing, through the appliance's own door, closes the
 * queues the tests above read.
 */
describe('a finished migration’s open shares', () => {
  it('stand on Attention, also when its status can be read only once', async () => {
    const tenant = asTenantId(TENANT_ID);
    const mapping = asMappingId(LEDGER_MAPPING_ID);
    await ledger.upsertShareGrants(
      tenant,
      mapping,
      ['Begroting.ods', 'Notulen.odt', 'Rooster.ods'].map((onLabel) => ({
        grantHash: createHash('sha256').update(onLabel).digest('hex'),
        subject: 'file',
        onLabel,
        grantee: 'collega@example.nl',
        role: 'viewer',
        viaLink: false,
        raw: 'reader',
        verdict: 'clean' as const,
        verdictTarget: 'Can view',
      })),
    );
    const press = (path: string, body?: unknown) =>
      fetch(`${base}/mappings/${MAPPING_ID}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    // One of the three is settled at the Sharing page, and two are left.
    const [settled] = await ledger.listShareGrants(tenant, mapping);
    expect((await press(`/sharing/${settled!.id}/decision`, { action: 'skip' })).status).toBe(200);
    // Only a migration that was started can be finished; Start itself would copy.
    await pool.query(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [LEDGER_MAPPING_ID]);
    // Over the failures the tests above left, as the owner may.
    expect((await press('/finish?force=true')).status).toBe(200);

    // The database answers the first read of the status, and fails every other.
    let statusReads = 0;
    const query = Client.prototype.query as (...args: unknown[]) => unknown;
    const failing = vi.spyOn(Client.prototype, 'query').mockImplementation(function (this: Client, ...args: unknown[]) {
      if (String(args[0]).startsWith('SELECT status FROM mailbox_mapping')) statusReads += 1;
      else return query.apply(this, args);
      return statusReads === 1 ? query.apply(this, args) : Promise.reject(new Error('the connection was lost'));
    } as never);
    let attention: { mappings: unknown[] };
    try {
      attention = (await (await fetch(`${base}/attention`)).json()) as typeof attention;
    } finally {
      failing.mockRestore();
    }

    expect(statusReads, 'the page read the migration’s status by another statement').toBeGreaterThan(0);
    // The two that are open, and none of the queues that finishing closed.
    expect(attention.mappings).toEqual([
      expect.objectContaining({
        mappingId: MAPPING_ID,
        finished: true,
        sharingOpen: 2,
        deletionsWaiting: 0,
        movesWaiting: 0,
        failuresWaiting: 0,
      }),
    ]);
  });
});
