// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A NEW ACCOUNT THAT FILLED UP AFTER THE FIRST COPY (workplan 0110; 2026-12-30).
 *
 * `a-new-account-that-is-full.unit.test.ts` holds when a pass says it, and
 * `room-again.unit.test.ts` what is tried again afterwards. This runs the
 * whole of it: the worker's own run for `run-delta-sync`, the sync loop, and
 * the ledger on a real PostgreSQL, on the pools the task opens (`app_user`,
 * under row security), with its mail over SMTP to a mail server in this
 * process. Only the two mailboxes are stood in for.
 *
 * Until that day each new message failed by itself and every pass read as
 * finished. No mail said why: the weekly summary counted items that could not
 * be copied. After five passes each message waited for somebody to decide
 * about it, also once there was room.
 *
 *  - the organisation's owners and admins are told at the third pass that
 *    could write nothing, once, however many come after it;
 *  - the migration's row says why, on the new account's side, meanwhile;
 *  - and with room again everything arrives by itself: what was still being
 *    tried with the first pass, and what had waited for a decision with the
 *    next one.
 *
 * UUID family: 0110f0e2-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Pool } from 'pg';
import type { LedgerDriver } from '@openmig/ledger';
import type { MappingId, TenantId } from '@openmig/shared';
import { MemorySource, MemoryTarget } from '../../../../packages/core/src/__testing__/memory.ts';
import type { JobRunnerPort, RunContext } from './run-context.ts';
import { aMailServer, type Mail } from './__testing__/a-mail-server-in-this-process.ts';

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
        concurrency: 1,
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: () => Promise.resolve(true),
        close: () => Promise.resolve(),
      });
    },
  };
});

/** A mailbox that can fill up: from then on it answers each new message as Dovecot does. */
class MailboxThatFillsUp extends MemoryTarget {
  full = false;
  override upsertEmail(...args: Parameters<MemoryTarget['upsertEmail']>) {
    if (this.full) return Promise.reject(new Error('APPEND failed: NO [OVERQUOTA] Quota exceeded (mailbox for user is full)'));
    return super.upsertEmail(...args);
  }
}

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
const urlWith = (change: (url: URL) => void): string => {
  const url = new URL(PG);
  change(url);
  return url.toString();
};

const P = '0110f0e2-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const MAPPING = `${P}31`;
const NOTHING_ASKED: JobRunnerPort = {
  name: 'pg-boss',
  enqueue: () => Promise.reject(new Error('a pass enqueues nothing')),
  enqueueAndWait: () => Promise.reject(new Error('a pass waits for nothing')),
  verdict: () => Promise.reject(new Error('a pass asks after no run')),
  cancel: () => Promise.reject(new Error('a pass cancels no run')),
};

const mailServer = aMailServer();
const old = new MemorySource();
const fresh = new MailboxThatFillsUp();
let owner: Pool;
let runPass: (payload: unknown, context: RunContext) => Promise<unknown>;
let passes = 0;
let letters = 0;

/** A new letter in the old account. */
const aLetter = () => {
  letters += 1;
  const id = `<letter-${letters}@example.org>`;
  old.add({ folderPath: 'INBOX', messageId: id, rfc822: `Message-ID: ${id}\r\nSubject: letter ${letters}\r\n\r\nhello` });
};

/** One pass, as the runner starts it, and the mails it sent that say the migration needs somebody. */
async function aPass(ends: 'well' | 'full'): Promise<Mail[]> {
  const before = mailServer.taken.length;
  passes += 1;
  const ran = runPass({ tenantId: TENANT, mappingId: MAPPING }, { runId: `0110f0e2-pass-${passes}`, attempt: 1, runner: NOTHING_ASKED });
  if (ends === 'full') await expect(ran, `pass ${passes}`).rejects.toThrow(/^email sync found no room in the new account \(target_full\)/);
  else await ran;
  return mailServer.taken.slice(before).filter((mail) => mail.text.includes('blijft mislukken'));
}

const row = async () =>
  (
    await owner.query<{ state: string; last_error_category: string | null; failed_side: string | null }>(
      `SELECT state, last_error_category, failed_side FROM migration_status WHERE mapping_id = $1 AND domain = 'email'`,
      [MAPPING],
    )
  ).rows[0];
/** The tries each failed letter has had, the most first. */
const triesOfTheFailed = async () =>
  (await owner.query<{ n: number }>(`SELECT attempt_count AS n FROM item WHERE mapping_id = $1 AND status = 'failed' ORDER BY 1 DESC`, [MAPPING])).rows.map(
    (r) => r.n,
  );
const forget = () => owner.query('DELETE FROM tenant WHERE id = $1', [TENANT]);

beforeAll(async () => {
  stand.accounts = { source: old, target: fresh };
  owner = new Pool({ connectionString: PG });
  await forget();
  await owner.query(`INSERT INTO tenant (id, name, status, settings) VALUES ($1, 'fixture', 'active', '{"notifications":{"locale":"nl"}}')`, [TENANT]);
  for (const [who, role, status] of [
    ['owner', 'owner', 'active'],
    ['admin', 'admin', 'active'],
    ['left', 'owner', 'removed'],
  ]) {
    await owner.query(`INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES ($1, $2, $3, $4, $5)`, [
      TENANT,
      `${who}-0110f0e2`,
      `${who}@full.example.test`,
      role,
      status,
    ]);
  }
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
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, name, status) VALUES ($1, $2, $3, $4, 'Mail 0110f0e2', 'active')`,
    [MAPPING, TENANT, `${P}21`, `${P}22`],
  );
  await owner.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [TENANT, MAPPING]);

  vi.stubEnv('APP_DATABASE_URL', urlWith((url) => Object.assign(url, { username: 'app_user', password: 'app_password' })));
  vi.stubEnv('SYSTEM_DATABASE_URL', urlWith((url) => url.searchParams.set('options', '-c role=ownpace_system')));
  vi.stubEnv('SMTP_HOST', '127.0.0.1');
  vi.stubEnv('SMTP_PORT', String(await mailServer.listen()));
  vi.stubEnv('NOTIFY_FROM', 'ownpace@example.test');
  vi.stubEnv('NOTIFY_TO', 'operator@example.test');
  vi.stubEnv('WEB_URL', 'https://app.example.test');
  // The Alpha has no data ceiling a pass would have to read.
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  ({ runDeltaSyncRun: runPass } = await import('./run-delta-sync.ts'));
}, 120_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  for (const socket of mailServer.sockets) socket.destroy();
  await mailServer.close();
  await forget();
  await owner.end();
});

describe('a new account that filled up after the first copy', () => {
  it('is told at the third pass, once, and everything arrives by itself once there is room', async () => {
    aLetter();
    aLetter();
    expect(await aPass('well'), 'the first copy').toEqual([]);
    expect(fresh.size()).toBe(2);
    expect(await row()).toEqual({ state: 'completed', last_error_category: null, failed_side: null });

    fresh.full = true;
    aLetter();
    expect(await aPass('full'), 'one bad pass is usually a blip').toEqual([]);
    expect(await row()).toEqual({ state: 'failed', last_error_category: 'target_full', failed_side: 'target' });
    aLetter();
    expect(await aPass('full')).toEqual([]);
    const [told, ...more] = await aPass('full');
    expect(more).toEqual([]);
    expect([...told!.to].sort()).toEqual(['admin@full.example.test', 'owner@full.example.test']);
    expect(told!.text).toContain('Deze migratie blijft mislukken bij: e-mail.');
    expect(told!.text).toContain('Het gaat mis bij het nieuwe account: Nextcloud.');
    expect(told!.text).toContain(`https://app.example.test/mappings/${MAPPING}`);

    aLetter();
    expect(await aPass('full'), 'the next pass').toEqual([]);
    expect(await aPass('full'), 'and the one after it').toEqual([]);
    expect(await triesOfTheFailed(), 'the first of them waits for somebody to decide by now').toEqual([5, 4, 2]);
    expect(fresh.size(), 'nothing fitted').toBe(2);

    // Somebody made room there, and pressed nothing here.
    fresh.full = false;
    expect(await aPass('well')).toEqual([]);
    expect(fresh.size(), 'the two that were still being tried').toBe(4);
    expect(await triesOfTheFailed(), 'and the one that waited has its tries back').toEqual([0]);
    expect(await aPass('well')).toEqual([]);
    expect(fresh.size(), 'and arrived with the next pass').toBe(5);
    expect(await triesOfTheFailed()).toEqual([]);
    expect(await row()).toEqual({ state: 'completed', last_error_category: null, failed_side: null });

    // It fills up again: that is news again.
    fresh.full = true;
    aLetter();
    expect(await aPass('full')).toEqual([]);
    expect(await aPass('full')).toEqual([]);
    expect(await aPass('full')).toHaveLength(1);
  }, 120_000);
});
