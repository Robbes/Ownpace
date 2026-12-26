// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SCAN STARTED TWICE COUNTS EACH MESSAGE ONCE (workplan 0188 T4, T8;
 * ADR-0056; hard rule 1).
 *
 * The scan's engine over the ledger's own store, on a real Postgres as
 * `app_user`, with a seeded mailbox in memory for the source. What only the
 * two together can show:
 *
 *  - a scan started again changes nothing, and one after new mail adds only
 *    that mail;
 *  - a folder under a new numbering counts the whole list again from zero,
 *    and a sender the person marked keeps its row and its mark through it;
 *  - a scan stopped by its deadline says how far it came on the row, and the
 *    next one goes on from the folders' cursors;
 *  - a yes taken back while the scan reads leaves nothing behind.
 *
 * Requires Postgres with both migration chains: `pnpm test:integration`, or
 * `./scripts/local-pg.sh up` and a config without the global setup.
 *
 * UUID family: 01880004-e29b-41d4-a716-4466554400xx.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Pool } from 'pg';
import { sql } from 'drizzle-orm';
import type { MailFolder, MappingId, TenantId } from '@openmig/shared';
import {
  createPgDb,
  deleteCorrespondentList,
  giveConsent,
  markScanQueued,
  readCorrespondentList,
  readCorrespondents,
  recordCorrespondentAction,
  withTenant,
} from '@openmig/ledger';
import * as schemaPg from '@openmig/ledger';
import { ledgerScanStore, scanCorrespondents, type CorrespondentScanStore } from './correspondent-scan.ts';
import { SeededMailbox, accountMail, newsletter, personalMail } from './__testing__/who-writes-fakes.ts';

const TEST_DB_URL = process.env.TEST_DATABASE_URL;
if (!TEST_DB_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

const T = '01880004-e29b-41d4-a716-446655440001' as TenantId;
const MAPPING = '01880004-e29b-41d4-a716-446655440011' as MappingId;
const CONNECTION = '01880004-e29b-41d4-a716-446655440101';
const SOURCE_MAILBOX = '01880004-e29b-41d4-a716-446655440201';
const TARGET_MAILBOX = '01880004-e29b-41d4-a716-446655440301';
const BY = 'subject-of-the-person';

const NOW = new Date('2026-12-25T23:00:00.000Z');
const DEADLINE = new Date('2026-12-25T23:50:00.000Z');

function appUserUrl(url: string): string {
  const u = new URL(url);
  u.username = 'app_user';
  u.password = 'app_password';
  return u.toString();
}

const INBOX: MailFolder = { path: 'INBOX', specialUse: 'inbox' };
const RECEIPTS: MailFolder = { path: 'Receipts', specialUse: 'normal' };

function mailbox(): SeededMailbox {
  return new SeededMailbox([INBOX, RECEIPTS, { path: 'Junk', specialUse: 'junk' }])
    .put('INBOX', newsletter(1, '2026-03-01T10:00:00Z'), personalMail(2, '2026-03-02T10:00:00Z'), newsletter(3, '2026-04-01T10:00:00Z'))
    .put('Receipts', accountMail(1, '2026-05-01T10:00:00Z'), accountMail(2, '2026-06-01T10:00:00Z'))
    .put('Junk', newsletter(1, '2026-05-01T10:00:00Z', 'spam.example'));
}

describe('the scan over the ledger, on a real database', () => {
  let db: ReturnType<typeof createPgDb>;
  let appPool: Pool;
  let store: CorrespondentScanStore;

  beforeAll(async () => {
    db = createPgDb(TEST_DB_URL);
    appPool = new Pool({ connectionString: appUserUrl(TEST_DB_URL) });
    await db.insert(schemaPg.tenant).values({ id: T, name: 'who-writes scan', status: 'active', settings: {} }).onConflictDoNothing();
    await db
      .insert(schemaPg.connection)
      .values({ id: CONNECTION, tenantId: T, role: 'source', kind: 'imap', displayName: 'src', config: {}, status: 'connected' })
      .onConflictDoNothing();
    for (const id of [SOURCE_MAILBOX, TARGET_MAILBOX]) {
      await db
        .insert(schemaPg.mailbox)
        .values({ id, tenantId: T, connectionId: CONNECTION, externalId: id, kind: 'user', status: 'active' })
        .onConflictDoNothing();
    }
    await db
      .insert(schemaPg.mailboxMapping)
      .values({ id: MAPPING, tenantId: T, sourceMailboxId: SOURCE_MAILBOX, targetMailboxId: TARGET_MAILBOX, mode: 'mirror', status: 'active' })
      .onConflictDoNothing();
    store = ledgerScanStore(appPool, T, MAPPING);
  });

  afterAll(async () => {
    await db.delete(schemaPg.tenant).where(sql`id = ${T}::uuid`);
    await appPool.end();
    await db.close();
  });

  beforeEach(async () => {
    await db.execute(sql`DELETE FROM correspondent_list WHERE tenant_id = ${T}::uuid`);
    await withTenant(appPool, T, (d) => giveConsent(d, T, MAPPING, { by: BY, notice: '2026-12-25' }));
  });

  // A press, as the door marks it, and then the scan: a reading begins only
  // on a row a press marked (`beginScan`). A scan still marked as reading,
  // as a run that died leaves it, is left as it is and read on.
  const scan = async (source: SeededMailbox, more: { now?: () => Date } = {}) => {
    await withTenant(appPool, T, (d) => markScanQueued(d, T, MAPPING, NOW));
    return scanCorrespondents({ source, store, deadline: DEADLINE, now: more.now ?? (() => NOW), ownAddress: 'me@old.example' });
  };
  const counts = async (): Promise<Record<string, number>> =>
    Object.fromEntries(
      (await withTenant(appPool, T, (d) => readCorrespondents(d, T, MAPPING))).map((s) => [s.senderKey, s.messages]).sort(),
    );
  const list = () => withTenant(appPool, T, (d) => readCorrespondentList(d, T, MAPPING));

  it('counts each message once, however often it is started', async () => {
    const source = mailbox();
    expect(await scan(source)).toEqual({ ended: 'finished', folders: 2, messagesRead: 5 });
    const first = await counts();
    expect(first).toEqual({ 'auto:bank.example': 2, 'list:news.shop.example': 2 });
    expect(await list()).toMatchObject({
      scanState: 'finished',
      foldersTotal: 2,
      foldersRead: 2,
      messagesRead: 5,
      folderCursors: { INBOX: 'seeded:1:3', Receipts: 'seeded:1:2' },
    });
    expect((await list())!.periodFrom?.toISOString()).toBe('2025-12-25T23:00:00.000Z');

    await scan(source);
    await scan(source);
    expect(await counts()).toEqual(first);

    source.put('INBOX', newsletter(4, '2026-07-01T10:00:00Z'));
    await scan(source);
    expect(await counts()).toEqual({ 'auto:bank.example': 2, 'list:news.shop.example': 3 });
    // No row anywhere for the person who simply wrote, or for what lay in Junk.
    const rows = await db.execute(sql`SELECT c::text AS row FROM correspondent c WHERE tenant_id = ${T}::uuid`);
    expect(JSON.stringify(rows.rows)).not.toMatch(/family\.example|spam\.example/);
  });

  it('counts the list again from zero under a new numbering, and keeps what the person marked', async () => {
    const source = mailbox();
    await scan(source);
    const before = await withTenant(appPool, T, (d) => readCorrespondents(d, T, MAPPING));
    const shop = before.find((s) => s.senderKey === 'list:news.shop.example')!;
    await withTenant(appPool, T, (d) => recordCorrespondentAction(d, T, MAPPING, shop.id, { action: 'stopped', by: BY }));

    source.renumber('INBOX');
    expect(await scan(source)).toEqual({ ended: 'finished', folders: 2, messagesRead: 5 });
    expect(await counts()).toEqual({ 'auto:bank.example': 2, 'list:news.shop.example': 2 });
    const after = await withTenant(appPool, T, (d) => readCorrespondents(d, T, MAPPING));
    const shopAfter = after.find((s) => s.senderKey === 'list:news.shop.example')!;
    expect(shopAfter.id).toBe(shop.id);
    expect(shopAfter.mark).toBe('stopped');
    // Its newest message is found under the new numbering.
    expect(shopAfter.lastRef).toBe('seeded:2:3:INBOX');
    expect((await list())!.folderCursors).toEqual({ INBOX: 'seeded:2:3', Receipts: 'seeded:1:2' });
  });

  it('says how far it came when its time is up, and goes on from there', async () => {
    const source = mailbox();
    let asked = 0;
    const stopped = await scan(source, { now: () => (asked++ < 4 ? NOW : DEADLINE) });
    expect(stopped).toMatchObject({ ended: 'stopped', because: 'time', foldersRead: 1, messagesRead: 3 });
    expect(await list()).toMatchObject({ scanState: 'stopped', stoppedBecause: 'time', foldersTotal: 2, foldersRead: 1, messagesRead: 3 });
    expect(await counts()).toEqual({ 'list:news.shop.example': 2 });

    expect(await scan(source)).toMatchObject({ ended: 'finished' });
    expect(await counts()).toEqual({ 'auto:bank.example': 2, 'list:news.shop.example': 2 });
    expect(await list()).toMatchObject({ scanState: 'finished', stoppedBecause: null });
  });

  it('leaves nothing behind when the yes is taken back while it reads', async () => {
    const source = mailbox();
    const original = source.readHeaderLines.bind(source);
    let readings = 0;
    source.readHeaderLines = async (folder, options) => {
      const read = await original(folder, options);
      readings += 1;
      // The person deletes the list while the second folder is being read.
      if (readings === 2) await withTenant(appPool, T, (d) => deleteCorrespondentList(d, T, MAPPING));
      return read;
    };
    expect(await scan(source)).toEqual({ ended: 'no_yes' });
    expect(await list()).toBeNull();
    for (const table of ['correspondent_list', 'correspondent', 'correspondent_action']) {
      const left = await db.execute(sql.raw(`SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = '${T}'`));
      expect(left.rows[0]?.n, table).toBe(0);
    }
  });
});
