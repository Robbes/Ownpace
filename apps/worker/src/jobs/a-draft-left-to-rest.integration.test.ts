// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHOSE PASS TAKES THE DRAFTS, ON THE MANAGED SERVICE (workplan 0092 T19).
 *
 * `a-draft-at-rest.unit.test.ts` holds when a draft waits. This runs the worker's own run for
 * `run-delta-sync` on a real PostgreSQL, on the pools the task opens, with only the two mailboxes
 * stood in for: the pass the schedule asks for leaves the draft of a moment ago, finishes all the
 * same, and writes down how many wait, which the migration's page reads. The pass a person asks for
 * by *Sync now* takes it, and then nothing waits.
 *
 * UUID family: 0092d219-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Pool } from 'pg';
import type { LedgerDriver } from '@openmig/ledger';
import type { MappingId, TenantId } from '@openmig/shared';
import { MemorySource, MemoryTarget } from '../../../../packages/core/src/__testing__/memory.ts';
import type { JobRunnerPort, RunContext } from './run-context.ts';

const stand = vi.hoisted(() => ({ accounts: undefined as undefined | { source: unknown; target: unknown } }));

// The builder, which would sign in to two accounts. The ledger and the cursors are the real ones, scoped as it scopes them.
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => {
  const { PgCursorStore, PgLedger, tenantScopedDb } = await import('@openmig/ledger');
  return {
    ...(await importOriginal<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
    buildDepsFromMapping: (pool: LedgerDriver, tenantId: TenantId, mappingId: MappingId) => {
      const db = tenantScopedDb(pool, tenantId);
      return Promise.resolve({
        ...stand.accounts!,
        tenantId,
        mappingId,
        ledger: new PgLedger(db),
        cursors: new PgCursorStore(db),
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: () => Promise.resolve(true),
        close: () => Promise.resolve(),
      });
    },
  };
});

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
const urlWith = (change: (url: URL) => void): string => {
  const url = new URL(PG);
  change(url);
  return url.toString();
};

const P = '0092d219-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const MAPPING = `${P}31`;
const NOTHING_ASKED: JobRunnerPort = {
  name: 'pg-boss',
  enqueue: () => Promise.reject(new Error('a pass enqueues nothing')),
  enqueueAndWait: () => Promise.reject(new Error('a pass waits for nothing')),
  verdict: () => Promise.reject(new Error('a pass asks after no run')),
  cancel: () => Promise.reject(new Error('a pass cancels no run')),
};

const old = new MemorySource();
const fresh = new MemoryTarget();
let owner: Pool;
let runPass: (payload: unknown, context: RunContext) => Promise<unknown>;
let passes = 0;

const aPass = (asked: { draftsToo?: true } = {}) => {
  passes += 1;
  return runPass({ tenantId: TENANT, mappingId: MAPPING, ...asked }, { runId: `0092d219-pass-${passes}`, attempt: 1, runner: NOTHING_ASKED });
};
/** What the migration's page reads of the e-mail row. */
const row = async () =>
  (
    await owner.query<{ state: string; drafts: number | null; items: number | null }>(
      `SELECT state, (last_pass_metrics ->> 'draftsWaiting')::int AS drafts, (last_pass_metrics ->> 'items')::int AS items
         FROM migration_status WHERE mapping_id = $1 AND domain = 'email'`,
      [MAPPING],
    )
  ).rows[0];
const forget = () => owner.query('DELETE FROM tenant WHERE id = $1', [TENANT]);

beforeAll(async () => {
  stand.accounts = { source: old, target: fresh };
  owner = new Pool({ connectionString: PG });
  await forget();
  await owner.query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'fixture', 'active')`, [TENANT]);
  for (const [connection, box, role, kind] of [
    [`${P}11`, `${P}21`, 'source', 'imap'],
    [`${P}12`, `${P}22`, 'target', 'nextcloud'],
  ]) {
    await owner.query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1, $2, $3, $4, $4, '{}', 'connected')`,
      [connection, TENANT, role, kind],
    );
    await owner.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [box, TENANT, connection]);
  }
  await owner.query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, name, status) VALUES ($1, $2, $3, $4, 'Mail 0092d219', 'active')`,
    [MAPPING, TENANT, `${P}21`, `${P}22`],
  );
  await owner.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [TENANT, MAPPING]);

  vi.stubEnv('APP_DATABASE_URL', urlWith((url) => Object.assign(url, { username: 'app_user', password: 'app_password' })));
  vi.stubEnv('SYSTEM_DATABASE_URL', urlWith((url) => url.searchParams.set('options', '-c role=ownpace_system')));
  // The Alpha has no data ceiling a pass would have to read.
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  ({ runDeltaSyncRun: runPass } = await import('./run-delta-sync.ts'));

  const letter = (folderPath: string, name: string, receivedAt: string) =>
    old.add({
      folderPath,
      specialUse: folderPath === 'Drafts' ? 'drafts' : 'inbox',
      messageId: `<${name}@example.org>`,
      receivedAt,
      rfc822: `Message-ID: <${name}@example.org>\r\nSubject: ${name}\r\n\r\nhello`,
    });
  letter('INBOX', 'from-piet', new Date().toISOString());
  letter('Drafts', 'to-mum', '2026-12-01T09:00:00.000Z');
  letter('Drafts', 'to-jan', new Date(Date.now() - 60_000).toISOString());
}, 120_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  await forget();
  await owner.end();
});

describe('a draft of a moment ago', () => {
  it('is left by the passes the schedule asks for, which finish, and say how many wait', async () => {
    await aPass();
    expect(fresh.size()).toBe(2);
    expect(await row()).toEqual({ state: 'completed', drafts: 1, items: 3 });
    // The folder is read again from where it stood, so the draft is still seen.
    await aPass();
    expect(fresh.size()).toBe(2);
    expect(await row()).toMatchObject({ state: 'completed', drafts: 1 });
    const said = await owner.query<{ message: string }>(
      `SELECT e.message FROM run_event e JOIN run r ON r.id = e.run_id WHERE r.mapping_id = $1 AND e.message LIKE '%draft(s)%'`,
      [MAPPING],
    );
    expect(said.rows.map((r) => r.message)).toHaveLength(2);
    expect(said.rows[0]!.message).toMatch(/^email: 1 draft\(s\) somebody wrote to within the last day were left for a later pass/);
  }, 60_000);

  it('goes along when somebody pressed Sync now, and then none waits', async () => {
    await aPass({ draftsToo: true });
    expect(fresh.size()).toBe(3);
    expect(await row()).toMatchObject({ state: 'completed', drafts: null });
    await aPass();
    expect(fresh.size()).toBe(3);
    expect(await row()).toMatchObject({ drafts: null });
  }, 60_000);
});
