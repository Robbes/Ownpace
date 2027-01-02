// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHOLE WEEKS, AND THEN THE MIGRATION STARTS OVER, IN REAL BOOKS (workplan 0190 T8, 2027-01-02). What `weeks-and-then-it-starts-over.unit.test.ts` throws with
 * dice, with the ledger and the cursors on a PostgreSQL, through the handle that the worker's passes have (`tenantScopedDb`: each statement a
 * transaction of its own) and as `app_user`, so under row security. What has to be one transaction is so here, or a killed worker shows it.
 * `START_OVER_SEEDS=from-to` runs other seeds.
 */
import { Pool } from 'pg';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PgCursorStore, PgLedger, tenantScopedDb } from '@openmig/ledger';
import { asAppUser } from '../../testing/src/managed-job.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
import { KINDS_OF_DATA } from './__testing__/two-accounts-that-live.ts';
import { IDS, weeks, type Books } from './__testing__/weeks-and-a-start-over.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const owner = new Pool({ connectionString: PG_CONNECTION_STRING, max: 2 });
const worker = new Pool({ connectionString: asAppUser(PG_CONNECTION_STRING), max: 8 });
const KINDS = KINDS_OF_DATA((fetch) => vi.stubGlobal('fetch', fetch));
const [from, to] = (process.env.START_OVER_SEEDS ?? '1-4').split('-').map(Number) as [number, number];

/** Two migrations into one new account, in empty books. */
async function books({ sameOldAccount }: { readonly sameOldAccount: boolean }): Promise<Books> {
  const { prefix: P, tenantId, mappings } = IDS;
  await seedMigration(owner, P, { source: { kind: 'imap' }, target: { kind: 'jmap' } });
  // Somebody can have connected one old account twice: then its address says that the two are one.
  await owner.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, display_name, primary_address, status) VALUES ($1, $2, $3, 'user', 'another', $4, 'active')`, [
    `${P}07`, tenantId, `${P}03`, sameOldAccount ? 'noor@example.test' : 'another@example.test',
  ]);
  await owner.query(`UPDATE mailbox SET primary_address = 'noor@example.test' WHERE id = $1`, [`${P}05`]);
  await owner.query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status) VALUES ($1, $2, $3, $4, 'mirror', 'paused')`,
    [mappings[1], tenantId, `${P}07`, `${P}06`],
  );
  const db = tenantScopedDb(worker, tenantId);
  return { tenantId, mappings, ledger: new PgLedger(db), cursors: new PgCursorStore(db) };
}

beforeEach(() => {
  for (const say of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
afterAll(async () => {
  await owner.query('DELETE FROM tenant WHERE id = $1', [IDS.tenantId]);
  await Promise.all([owner.end(), worker.end()]);
});

describe.each(KINDS)('%s', (_name, kind) => {
  it(`nothing is lost, and nothing that is somebody else's goes (seeds ${from} to ${to})`, async () => {
    const wrong: string[] = [];
    for (let seed = from; seed <= to; seed += 1) await weeks(seed, kind, books).catch((err: unknown) => void wrong.push(`seed ${seed}: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`));
    expect(wrong.length, wrong.slice(0, 3).join('\n\n')).toBe(0);
  });
});
