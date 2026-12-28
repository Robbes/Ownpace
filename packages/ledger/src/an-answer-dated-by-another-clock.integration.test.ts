// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ANSWER DATED BY ANOTHER CLOCK (workplan 0117 T2, 2026-12-24).
 *
 * What the destination answered about a copy counts for as long as that copy is
 * the one there is, which is read off two dates: the answer's and the copy's
 * last write. The database dated the copy, and the process that read it back
 * dated the answer. On one machine that is one clock. With the database on
 * another it is two, and a process a few minutes ahead called its answer newer
 * than a copy written after it: *Verified*, about a copy nobody had read. So the
 * database dates both.
 *
 * Against a real database, because the embedded one takes its clock from the
 * process, and there the two are never apart.
 */

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { asMappingId, asTenantId } from '@openmig/shared';
import { createPgDb, type PgDatabase } from './db.ts';
import { ConfirmationStore } from './confirmation-store.ts';
import { PgLedger } from './ledger.ts';
import { RunStore } from './run-store.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Integration tests require Testcontainers to be running. ' +
      'Run: pnpm test:integration',
  );
}

// Namespace 0117c10c for this file.
const TENANT = asTenantId('0117c10c-e29b-41d4-a716-446655440001' as never);
const MAPPING = asMappingId('0117c10c-e29b-41d4-a716-446655440002' as never);
const CONNECTION = '0117c10c-e29b-41d4-a716-446655440011';
const FROM = '0117c10c-e29b-41d4-a716-446655440021';
const TO = '0117c10c-e29b-41d4-a716-446655440022';
const ITEM = '0117c10c-e29b-41d4-a716-446655440031';

const HOUR = 3_600_000;

describe('an answer is dated by the clock that dates the copies (integration)', () => {
  let db: PgDatabase;
  let store: ConfirmationStore;
  let runId: string;

  beforeAll(async () => {
    db = createPgDb(PG_CONNECTION_STRING);
    store = new ConfirmationStore(db);
    await db.execute(sql`
      INSERT INTO tenant (id, name, status) VALUES (${TENANT}, 'Two clocks', 'active') ON CONFLICT (id) DO NOTHING
    `);
    await db.execute(sql`
      INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
      VALUES (${CONNECTION}, ${TENANT}, 'source', 'imap', 'c', '{}', 'connected') ON CONFLICT (id) DO NOTHING
    `);
    for (const [id, address] of [
      [FROM, 'from@clocks.example'],
      [TO, 'to@clocks.example'],
    ]) {
      await db.execute(sql`
        INSERT INTO mailbox (id, tenant_id, connection_id, external_id, kind, display_name, status)
        VALUES (${id}, ${TENANT}, ${CONNECTION}, ${address}, 'user', ${address}, 'active') ON CONFLICT (id) DO NOTHING
      `);
    }
    await db.execute(sql`
      INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status)
      VALUES (${MAPPING}, ${TENANT}, ${FROM}, ${TO}, 'mirror', 'active') ON CONFLICT (id) DO NOTHING
    `);
    runId = await new RunStore(db).startRun({ tenantId: TENANT, mappingId: MAPPING, kind: 'confirm', trigger: 'manual' });
  });

  beforeEach(async () => {
    await db.execute(sql`DELETE FROM item WHERE tenant_id = ${TENANT}`);
    await db.execute(sql`
      INSERT INTO item (id, tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, content_hash,
                        status, first_seen_at)
      VALUES (${ITEM}, ${TENANT}, ${MAPPING}, 'file', '/', '/tax.pdf', 'h1', 'c1', 'copied', now() - interval '1 day')
    `);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** This process's clock alone, so long off: the database's goes on as it was. */
  const processClockOff = (by: number) => {
    const at = Date.now() + by;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at);
  };
  const readBack = () => store.record({ tenantId: TENANT, runId, finding: { itemId: ITEM, answer: { onTarget: true, comparison: 'match' } } });
  const copiedAgain = () =>
    new PgLedger(db).recordUpdate({
      tenantId: TENANT,
      mappingId: MAPPING,
      itemType: 'file',
      naturalKeyHash: 'h1',
      contentHash: 'c2',
      targetId: 't1',
      createdAt: '2026-12-24T09:00:00.000Z',
      status: 'updated',
    });
  const theRow = async () => (await store.rowsFor({ tenantId: TENANT, mappingId: MAPPING }))[0]!;

  it('from a process an hour ahead, it does not outlive the copy it is about', async () => {
    processClockOff(HOUR);
    await readBack();
    expect((await theRow()).state).toBe('verified');

    await copiedAgain();
    expect(await theRow()).toMatchObject({ state: 'unchecked', confirmedAt: null });
  });

  it('from a process an hour behind, it counts for the copy it is about', async () => {
    await copiedAgain();
    // A read-back begins after the copy it is about, and here nothing stood
    // between the two. In CI on 2026-12-28 both fell in one millisecond, and
    // the row said *unchecked*: a tie is taken for a later copy, as the case
    // below holds. So the database's own clock, the one that dates both, moves
    // on first.
    await db.execute(sql`SELECT pg_sleep(0.005)`);
    processClockOff(-HOUR);
    await readBack();
    expect((await theRow()).state).toBe('verified');
  });

  it('in the very millisecond of the copy, it is taken for an earlier copy’s', async () => {
    await copiedAgain();
    await db.execute(sql`SELECT pg_sleep(0.005)`);
    await readBack();
    expect((await theRow()).state).toBe('verified');

    // The answer's date, set to the copy's own: which came first cannot be read
    // from a millisecond, and an answer is only ever about a copy from before
    // its read-back began. So the copy counts as the later one.
    await db.execute(sql`UPDATE item SET confirmed_at = last_synced_at WHERE id = ${ITEM}`);
    expect(await theRow()).toMatchObject({ state: 'unchecked', confirmedAt: null });
  });
});
