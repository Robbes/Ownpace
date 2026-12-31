// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A NEW ACCOUNT WHOSE SERVER IS AWAY, FROM THE PASS TO THE MAIL (workplan 0030
 * T2; 2026-12-30).
 *
 * `a-new-account-whose-server-is-away.unit.test.ts` holds what a pass does, and
 * `a-connection-that-ended-is-told-once.unit.test.ts` when it is told. This runs
 * the whole of it: the worker's own run for `run-delta-sync`, the sync loop, and
 * the ledger on a real PostgreSQL, on the pools the task opens (`app_user`,
 * under row security), with its mail over SMTP to a mail server in this
 * process. Only the two mailboxes are stood in for.
 *
 * Until that day `fetch failed` was a failure that nobody knew. Each message was
 * counted a try for it, waited for a person after five passes and went on
 * waiting once the server was back.
 *
 *  - every pass fails as the network's, on the new account's side, and no
 *    message is counted a try;
 *  - the organisation hears nothing of it for a day, and then once, in the words
 *    of a migration that keeps failing;
 *  - and the first pass after it copies everything, with nobody deciding
 *    anything.
 *
 * UUID family: 0030f0e3-e29b-41d4-a716-44665544xxxx.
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

/** A mailbox whose server can be away: a request to it gets no answer, as undici says it. */
class MailboxThatCanBeAway extends MemoryTarget {
  away = false;
  override ensureMailbox(...args: Parameters<MemoryTarget['ensureMailbox']>) {
    if (!this.away) return super.ensureMailbox(...args);
    const cause = Object.assign(new Error('connect ECONNREFUSED 192.0.2.7:443'), { code: 'ECONNREFUSED' });
    return Promise.reject(new TypeError('fetch failed', { cause }));
  }
}

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
const urlWith = (change: (url: URL) => void): string => {
  const url = new URL(PG);
  change(url);
  return url.toString();
};

const P = '0030f0e3-e29b-41d4-a716-4466554400';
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
const fresh = new MailboxThatCanBeAway();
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
async function aPass(ends: 'well' | 'away'): Promise<Mail[]> {
  const before = mailServer.taken.length;
  passes += 1;
  const ran = runPass({ tenantId: TENANT, mappingId: MAPPING }, { runId: `0030f0e3-pass-${passes}`, attempt: 1, runner: NOTHING_ASKED });
  if (ends === 'away') await expect(ran, `pass ${passes}`).rejects.toThrow(/^email sync failed \(network\)/);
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
      `${who}-0030f0e3`,
      `${who}@away.example.test`,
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
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, name, status) VALUES ($1, $2, $3, $4, 'Mail 0030f0e3', 'active')`,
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

/** How many messages have been counted a try. */
const tried = async () => (await owner.query<{ n: number }>(`SELECT count(*)::int AS n FROM item WHERE mapping_id = $1 AND status = 'failed'`, [MAPPING])).rows[0]!.n;

describe('a new account whose server is away', () => {
  it('costs no message a try, is told once it has been away for a day, and everything arrives with the first pass after it', async () => {
    aLetter();
    aLetter();
    expect(await aPass('well'), 'the first copy').toEqual([]);
    expect(fresh.size()).toBe(2);

    fresh.away = true;
    // Longer than a message is tried before it is left for somebody to decide.
    for (let n = 1; n <= 7; n += 1) {
      aLetter();
      expect(await aPass('away'), `pass ${n} of the night`).toEqual([]);
      expect(await row()).toEqual({ state: 'failed', last_error_category: 'network', failed_side: 'target' });
    }
    expect(await tried()).toBe(0);

    // A day later.
    await owner.query(`UPDATE run SET started_at = started_at - interval '24 hours', finished_at = finished_at - interval '24 hours' WHERE mapping_id = $1`, [
      MAPPING,
    ]);
    const [told, ...more] = await aPass('away');
    expect(more).toEqual([]);
    expect([...told!.to].sort()).toEqual(['admin@away.example.test', 'owner@away.example.test']);
    expect(told!.text).toContain('Deze migratie blijft mislukken bij: e-mail.');
    expect(told!.text).toContain('Het gaat mis bij het nieuwe account: Nextcloud.');
    expect(told!.text).toContain(`https://app.example.test/mappings/${MAPPING}`);
    expect(await aPass('away'), 'the next pass').toEqual([]);

    fresh.away = false;
    expect(await aPass('well')).toEqual([]);
    expect(fresh.size(), 'all of them, at once').toBe(9);
    expect(await tried()).toBe(0);
    expect(await row()).toEqual({ state: 'completed', last_error_category: null, failed_side: null });
  }, 120_000);
});
