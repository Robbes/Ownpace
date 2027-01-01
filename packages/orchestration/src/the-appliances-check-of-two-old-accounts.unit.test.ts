// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE APPLIANCE'S CHECK BEFORE THE SWITCH, FOR TWO OLD ACCOUNTS WITH THE SAME MAIL (0092 T41, 2027-01-01).
 *
 * A mail that another of the operator's old accounts brought to the new one is held to that account's bytes, and not to this
 * one's. The hosted edition reads from its accounts which migrations go together. An appliance has them in the operator's
 * files, so it says so itself (`othersInto`), and `verifyMapping` has to hand that on: without it nobody with two old accounts on
 * an appliance could switch over the second. What the check makes of it is held to in core and in the ledger.
 *
 * UUID family 00920141-e29b-41d4-a716-4466554414XX, unused elsewhere in the repo.
 */
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createPgliteDb, PgLedger, runMigrations, type LedgerDriver, type OthersInto, type PgDatabase } from '@openmig/ledger';
import { asMappingId, asTenantId, contentHash, naturalKeyHash, parseMappingConfig } from '@openmig/shared';
import { mailAccountOverJmap } from '../../connectors/src/__testing__/mail-account-over-jmap.ts';
import { verifyMapping } from './orchestration.ts';

const P = '00920141-e29b-41d4-a716-4466554414';
const TENANT = asTenantId(`${P}01`);
const [FIRST, SECOND] = [asMappingId(`${P}02`), asMappingId(`${P}03`)];
const PASSWORD_ENV = 'A_PASSWORD_FOR_THE_CHECK_OF_TWO';
const NEW_ACCOUNT = 'noor@new.example.com';

const source = { type: 'imap-oauth2', host: 'imap.example.invalid', port: 993, user: 'noor@work.example', auth: { kind: 'login', passwordFromEnv: PASSWORD_ENV } };
const target = { type: 'jmap', baseUrl: 'https://mail.example.com', user: NEW_ACCOUNT, auth: { kind: 'basic', passwordFromEnv: PASSWORD_ENV } };
const second = parseMappingConfig({ tenantId: TENANT, mappingId: SECOND, source, target, domains: { mail: { enabled: true, source, target } } });

let driver: LedgerDriver;
let ledgerDb: PgDatabase;
beforeAll(async () => {
  process.env[PASSWORD_ENV] = 'not-a-real-password';
  ({ driver, db: ledgerDb } = await createPgliteDb({}));
  await runMigrations({ driver, logger: () => {} });
  const conn = await driver.acquire();
  try {
    await conn.query('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'an appliance with two old accounts']);
    await conn.query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','m','{}'::jsonb,'connected')`, [`${P}10`, TENANT]);
    await conn.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1,$2,$3,'user')`, [`${P}11`, TENANT, `${P}10`]);
    for (const mapping of [FIRST, SECOND]) await conn.query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [mapping, TENANT, `${P}11`]);
  } finally {
    await conn.release();
  }
}, 120_000);
afterAll(async () => {
  delete process.env[PASSWORD_ENV];
  await driver?.end();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('lets the second account switch over, where the operator’s files say that both go to one new account', async () => {
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
  const server = mailAccountOverJmap({ login: NEW_ACCOUNT });
  vi.stubGlobal('fetch', server.fetch);
  const ledger = new PgLedger(ledgerDb);
  const letters = Array.from({ length: 12 }, (_, n) => `<both-${n}@mail.org>`);
  for (const messageId of letters) {
    const targetId = server.put(messageId, 'inbox');
    const row = { tenantId: TENANT, itemType: 'email' as const, naturalKeyHash: naturalKeyHash(messageId), collection: 'INBOX', targetId, createdAt: '2027-01-01T00:00:00Z' };
    await ledger.recordIfAbsent({ ...row, mappingId: FIRST, contentHash: contentHash(new TextEncoder().encode(`Message-ID: ${messageId}\r\n\r\n`)), status: 'copied' });
    await ledger.recordIfAbsent({ ...row, mappingId: SECOND, contentHash: contentHash(new TextEncoder().encode(`Received: by another server\r\nMessage-ID: ${messageId}\r\n\r\n`)), status: 'adopted' });
  }
  const check = (othersInto: OthersInto) => verifyMapping(second, { ledgerDb, othersInto });
  expect(await check((id) => ({ mine: { id }, others: [{ id: FIRST, surely: true }] }))).toMatchObject({ overallStatus: 'PASS', mail: { checksumMismatches: 0, cameAlong: 10 } });
  // And an appliance whose files say nothing of the kind holds it to the bytes, as ever.
  expect(await check((id) => ({ mine: { id }, others: [] }))).toMatchObject({ overallStatus: 'FAIL', mail: { checksumMismatches: 10 } });
});
