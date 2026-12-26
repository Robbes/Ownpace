// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LIST OF WHO WRITES THAT GOES WITH ITS YES (ADR-0056; workplan 0188 T3,
 * T8; migration 0078).
 *
 * The three tables of the list, asked of a real Postgres as `app_user`, the
 * way the doors and the scan reach them:
 *
 *  - nothing can be written for a mailbox while there is no yes, and another
 *    organisation never sees a list, a sender or a mark, nor can it write
 *    into this one's;
 *  - a part's counts and its cursor are one transaction: a part that fails
 *    leaves neither, so a message is counted once however often a scan
 *    starts;
 *  - a new numbering counts the list again from zero, and what the person
 *    marked is kept through it;
 *  - taking the yes back is one statement that leaves nothing, and deleting
 *    the migration takes the list with it;
 *  - the 90 days: only a list whose mailbox's mail migration finished more
 *    than 90 days ago is deleted;
 *  - what is recorded of a write names ids only, never a sender;
 *  - a reading begins only on a row a press marked, goes on by itself only
 *    from the stops that say so, and one a restart cut short is said to be
 *    interrupted (the workers' fit review, 2026-12-26);
 *  - a mark names a sender of its own organisation and no other, by a
 *    foreign key on both, and is only ever added (the database's fit review).
 *
 * Requires Postgres with both migration chains: `pnpm test:integration`, or
 * `./scripts/local-pg.sh up` and a config without the global setup.
 *
 * UUID family: 01880003-e29b-41d4-a716-4466554400xx. Senders are invented, at
 * `example` domains.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Pool } from 'pg';
import { sql } from 'drizzle-orm';
import { tallyMessages, type MessageRead, type SenderTally, type TenantId, type MappingId } from '@openmig/shared';
import { createPgDb, withTenant } from './db.ts';
import * as schemaPg from './schema-pg.ts';
import {
  CORRESPONDENT_LIST_KEPT_DAYS,
  beginScan,
  deleteCorrespondentList,
  moveAccountListIntoMigration,
  endScan,
  endScanLeftOpen,
  giveConsent,
  markScanQueued,
  pruneCorrespondentLists,
  readMailMigrationEnd,
  readConsentedAnchors,
  readCorrespondent,
  readCorrespondentList,
  readCorrespondents,
  recordCorrespondentAction,
  recordCorrespondentEvent,
  recountFromZero,
  requeueStoppedScan,
  waitUnderAHold,
  writeScanPart,
} from './correspondent-store.ts';

const TEST_DB_URL = process.env.TEST_DATABASE_URL;
if (!TEST_DB_URL) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}

const A = '01880003-e29b-41d4-a716-446655440001' as TenantId;
const B = '01880003-e29b-41d4-a716-446655440002' as TenantId;
const MAPPING_A = '01880003-e29b-41d4-a716-446655440011' as MappingId;
const MAPPING_A2 = '01880003-e29b-41d4-a716-446655440013' as MappingId;
const MAPPING_B = '01880003-e29b-41d4-a716-446655440012' as MappingId;
/** An account of each organisation that is in no migration: what a list can hang on since migration 0079. */
const ACCOUNT_A = '01880003-e29b-41d4-a716-446655440151';
const ACCOUNT_B = '01880003-e29b-41d4-a716-446655440152';
const BY = 'subject-of-the-person';
const NOTICE = '2026-12-25';

function appUserUrl(url: string): string {
  const u = new URL(url);
  u.username = 'app_user';
  u.password = 'app_password';
  return u.toString();
}

const day = (n: number): string => new Date(Date.parse('2026-01-01T09:00:00Z') + n * 86_400_000).toISOString();

function mail(ref: string, at: number, lines: Record<string, string>): MessageRead {
  return { ref, receivedAt: day(at), lines: Object.entries(lines).map(([name, value]) => ({ name, value })) };
}

const SHOP = (ref: string, at: number): MessageRead =>
  mail(ref, at, {
    From: 'The Shop <news@shop.example>',
    'List-Id': '<news.shop.example>',
    'List-Unsubscribe': '<https://shop.example/u/1>',
    'Authentication-Results': 'mx.old.example; dkim=pass header.d=shop.example',
  });
const BANK = (ref: string, at: number): MessageRead =>
  mail(ref, at, { From: 'Bank <service@bank.example>', 'Auto-Submitted': 'auto-generated' });
const FRIEND = (ref: string, at: number): MessageRead => mail(ref, at, { From: 'Jan <jan@family.example>' });

const tallies = (messages: MessageRead[]): SenderTally[] => [...tallyMessages(messages).values()];

const FOREIGN_KEY_VIOLATION = '23503';
const CHECK_VIOLATION = '23514';
const INSUFFICIENT_PRIVILEGE = '42501';

/** How the database answered: its own code, and the constraint it names, from under the query wrapper. */
async function answerTo(work: Promise<unknown>): Promise<{ code: string; constraint?: string } | 'taken'> {
  try {
    await work;
    return 'taken';
  } catch (thrown) {
    for (let error: unknown = thrown; typeof error === 'object' && error !== null; error = (error as { cause?: unknown }).cause) {
      const { code, constraint } = error as { code?: unknown; constraint?: unknown };
      if (typeof code === 'string') return { code, ...(typeof constraint === 'string' ? { constraint } : {}) };
    }
    return { code: 'no code' };
  }
}

describe('the list of who writes to a mailbox, on a real database', () => {
  let db: ReturnType<typeof createPgDb>;
  let appPool: Pool;

  /** One source connection per organisation, and a mailbox of its own for each migration. */
  async function seedTenant(tenantId: TenantId, mappings: MappingId[], suffix: string): Promise<void> {
    const connId = `01880003-e29b-41d4-a716-4466554401${suffix}`;
    await db.insert(schemaPg.tenant).values({ id: tenantId, name: `T-${suffix}`, status: 'active', settings: {} }).onConflictDoNothing();
    await db
      .insert(schemaPg.connection)
      .values({ id: connId, tenantId, role: 'source', kind: 'imap', displayName: 'src', config: {}, status: 'connected' })
      .onConflictDoNothing();
    for (const id of mappings) {
      // The migration's own last two digits name its mailboxes.
      const own = id.slice(-2);
      const srcMb = `01880003-e29b-41d4-a716-4466554402${own}`;
      const tgtMb = `01880003-e29b-41d4-a716-4466554403${own}`;
      for (const mailboxId of [srcMb, tgtMb]) {
        await db
          .insert(schemaPg.mailbox)
          .values({ id: mailboxId, tenantId, connectionId: connId, externalId: mailboxId, kind: 'user', status: 'active' })
          .onConflictDoNothing();
      }
      await db
        .insert(schemaPg.mailboxMapping)
        .values({ id, tenantId, sourceMailboxId: srcMb, targetMailboxId: tgtMb, mode: 'mirror', status: 'active' });
    }
  }

  beforeAll(async () => {
    db = createPgDb(TEST_DB_URL);
    appPool = new Pool({ connectionString: appUserUrl(TEST_DB_URL) });
    await seedTenant(A, [MAPPING_A, MAPPING_A2], '01');
    await seedTenant(B, [MAPPING_B], '02');
    await seedAccounts();
  });

  /** An account of each organisation that no migration reads. */
  async function seedAccounts(): Promise<void> {
    for (const [id, tenantId] of [
      [ACCOUNT_A, A],
      [ACCOUNT_B, B],
    ] as const) {
      await db
        .insert(schemaPg.connection)
        .values({ id, tenantId, role: 'source', kind: 'imap', displayName: 'an account', config: {}, status: 'connected' })
        .onConflictDoNothing();
    }
  }

  afterAll(async () => {
    await db.delete(schemaPg.tenant).where(sql`id IN (${A}::uuid, ${B}::uuid)`);
    await appPool.end();
    await db.close();
  });

  beforeEach(async () => {
    await db.execute(sql`DELETE FROM correspondent_list WHERE tenant_id IN (${A}::uuid, ${B}::uuid)`);
    await db.execute(sql`DELETE FROM path_lifecycle WHERE tenant_id IN (${A}::uuid, ${B}::uuid)`);
    await db.execute(sql`DELETE FROM audit_log WHERE tenant_id IN (${A}::uuid, ${B}::uuid)`);
  });

  const asA = <T>(fn: Parameters<typeof withTenant<T>>[2]) => withTenant(appPool, A, fn);
  const asB = <T>(fn: Parameters<typeof withTenant<T>>[2]) => withTenant(appPool, B, fn);
  const yes = () => asA((d) => giveConsent(d, A, MAPPING_A, { by: BY, notice: NOTICE }));
  const part = (folder: string, cursor: string, messages: MessageRead[], folderDone = false, at = '2026-12-25T23:00:00Z') =>
    asA((d) =>
      writeScanPart(d, A, MAPPING_A, {
        folder,
        cursor,
        tallies: tallies(messages),
        messagesRead: messages.length,
        folderDone,
        now: new Date(at),
      }),
    );

  it('writes nothing for a mailbox while there is no yes', async () => {
    expect(await asA((d) => readCorrespondentList(d, A, MAPPING_A))).toBeNull();
    // The scan's own write refuses, and writes nothing.
    expect(await part('INBOX', 'headers:1:5', [SHOP('m1', 1)])).toBe(false);
    expect(await asA((d) => readCorrespondents(d, A, MAPPING_A))).toEqual([]);
    // And the database refuses a sender with no list under it, whoever writes it.
    await expect(
      asA((d) =>
        d.execute(sql`
          INSERT INTO correspondent (tenant_id, anchor_id, sender_key, kind, domain, messages, confirmed_messages,
                                     first_seen_at, last_seen_at, last_ref)
          VALUES (${A}::uuid, ${MAPPING_A}::uuid, 'list:news.shop.example', 'list', 'shop.example', 1, 0, now(), now(), 'm1')`),
      ),
    ).rejects.toThrow();
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, new Date()))).toBe('no_list');
  });

  it('records the yes once, and the same yes again moves neither its day nor its notice', async () => {
    const first = await yes();
    expect(first.given).toBe(true);
    expect(first.list).toMatchObject({ anchorId: MAPPING_A, of: 'migration', consentedBy: BY, notice: NOTICE, scanState: 'never', folderCursors: {} });
    const again = await asA((d) => giveConsent(d, A, MAPPING_A, { by: 'somebody-else', notice: 'another-notice' }));
    expect(again.given).toBe(false);
    expect(again.list.consentedBy).toBe(BY);
    expect(again.list.notice).toBe(NOTICE);
    expect(again.list.consentedAt.getTime()).toBe(first.list.consentedAt.getTime());
    expect(await asA((d) => readConsentedAnchors(d, A))).toEqual([MAPPING_A]);
  });

  it('another organisation never sees a list, a sender or a mark, and cannot write into this one', async () => {
    await yes();
    await part('INBOX', 'headers:1:5', [SHOP('m1', 1)]);
    const [shop] = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    await asA((d) => recordCorrespondentAction(d, A, MAPPING_A, shop!.id, { action: 'stopped', by: BY }));

    expect(await asB((d) => readCorrespondentList(d, A, MAPPING_A))).toBeNull();
    expect(await asB((d) => readCorrespondents(d, A, MAPPING_A))).toEqual([]);
    expect(await asB((d) => readCorrespondent(d, A, MAPPING_A, shop!.id))).toBeNull();
    for (const table of ['correspondent_list', 'correspondent', 'correspondent_action']) {
      const bare = await asB(async (d) => (await d.execute(sql.raw(`SELECT * FROM ${table}`))).rows);
      expect(bare, table).toEqual([]);
    }
    // B cannot say yes for A's mailbox, mark A's sender, or delete A's list.
    await expect(asB((d) => giveConsent(d, A, MAPPING_A2, { by: 'b', notice: NOTICE }))).rejects.toThrow();
    expect(await asB((d) => recordCorrespondentAction(d, A, MAPPING_A, shop!.id, { action: 'kept', by: 'b' }))).toBeNull();
    expect(await asB((d) => deleteCorrespondentList(d, A, MAPPING_A))).toEqual({ deleted: false, senders: 0 });
    expect((await asA((d) => readCorrespondent(d, A, MAPPING_A, shop!.id)))?.mark).toBe('stopped');
  });

  it('adds a part up, keeps no trace of a person who simply wrote, and moves the folder’s cursor with it', async () => {
    await yes();
    expect(await part('INBOX', 'headers:1:3', [SHOP('m1', 1), FRIEND('m2', 2), BANK('m3', 3)])).toBe(true);
    expect(await part('INBOX', 'headers:1:6', [SHOP('m4', 10), FRIEND('m5', 11), SHOP('m6', 20)], true)).toBe(true);

    const senders = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    expect(senders.map((s) => s.senderKey)).toEqual(['list:news.shop.example', 'auto:bank.example']);
    expect(senders[0]).toMatchObject({
      kind: 'list',
      displayName: 'The Shop',
      domain: 'shop.example',
      listId: 'news.shop.example',
      messages: 3,
      confirmedMessages: 3,
      lastRef: 'm6',
      offers: { link: true, mail: false, oneClick: false },
      lastConfirmed: true,
      mark: null,
    });
    expect(senders[0]!.firstSeenAt?.toISOString()).toBe(day(1));
    expect(senders[0]!.lastSeenAt?.toISOString()).toBe(day(20));
    expect(senders[1]).toMatchObject({ kind: 'automated', messages: 1, lastConfirmed: false });
    // Nothing anywhere names the friend.
    const everything = await db.execute(sql`SELECT c::text AS row FROM correspondent c WHERE tenant_id = ${A}::uuid`);
    expect(JSON.stringify(everything.rows)).not.toMatch(/family\.example|Jan/);

    const list = await asA((d) => readCorrespondentList(d, A, MAPPING_A));
    expect(list).toMatchObject({ folderCursors: { INBOX: 'headers:1:6' }, messagesRead: 6, foldersRead: 1 });
  });

  it('writes a part’s counts and its cursor together or not at all', async () => {
    await yes();
    await part('INBOX', 'headers:1:3', [SHOP('m1', 1)]);
    await expect(
      asA(async (d) => {
        await writeScanPart(d, A, MAPPING_A, {
          folder: 'INBOX',
          cursor: 'headers:1:9',
          tallies: tallies([SHOP('m7', 30), BANK('m8', 31)]),
          messagesRead: 2,
          folderDone: true,
          now: new Date(),
        });
        throw new Error('the connection went');
      }),
    ).rejects.toThrow('the connection went');

    const list = await asA((d) => readCorrespondentList(d, A, MAPPING_A));
    expect(list).toMatchObject({ folderCursors: { INBOX: 'headers:1:3' }, messagesRead: 1, foldersRead: 0 });
    const senders = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    expect(senders.map((s) => [s.senderKey, s.messages])).toEqual([['list:news.shop.example', 1]]);
  });

  it('marks a sender, the newest mark being its state, and the same mark again writing nothing', async () => {
    await yes();
    await part('INBOX', 'headers:1:3', [SHOP('m1', 1)]);
    const [shop] = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    const mark = (action: 'stopped' | 'moved' | 'kept' | 'cleared') =>
      asA((d) => recordCorrespondentAction(d, A, MAPPING_A, shop!.id, { action, by: BY }));

    expect(await mark('cleared')).toMatchObject({ changed: false, sender: { mark: null } });
    expect(await mark('stopped')).toMatchObject({ changed: true, sender: { mark: 'stopped' } });
    expect(await mark('stopped')).toMatchObject({ changed: false });
    expect(await mark('moved')).toMatchObject({ changed: true, sender: { mark: 'moved' } });
    expect(await mark('cleared')).toMatchObject({ changed: true, sender: { mark: null, markedAt: null } });
    const rows = await db.execute(sql`SELECT action FROM correspondent_action WHERE tenant_id = ${A}::uuid ORDER BY acted_at, id`);
    expect(rows.rows.map((r) => r.action)).toEqual(['stopped', 'moved', 'cleared']);
    // A sender of another mailbox's list is not this one's.
    expect(await asA((d) => recordCorrespondentAction(d, A, MAPPING_A2, shop!.id, { action: 'kept', by: BY }))).toBeNull();
  });

  it('counts the list again from zero, and keeps what the person marked through it', async () => {
    await yes();
    await part('INBOX', 'headers:1:3', [SHOP('m1', 1), BANK('m2', 2)]);
    const before = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    const shop = before.find((s) => s.senderKey === 'list:news.shop.example')!;
    await asA((d) => recordCorrespondentAction(d, A, MAPPING_A, shop.id, { action: 'stopped', by: BY }));

    await asA((d) => recountFromZero(d, A, MAPPING_A, new Date()));
    const zeroed = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    // The bank, which nobody marked, is gone; the shop is kept, with nothing counted.
    expect(zeroed).toHaveLength(1);
    expect(zeroed[0]).toMatchObject({ id: shop.id, messages: 0, firstSeenAt: null, lastSeenAt: null, lastRef: null, mark: 'stopped' });
    expect(await asA((d) => readCorrespondentList(d, A, MAPPING_A))).toMatchObject({ folderCursors: {}, messagesRead: 0 });

    // The new count finds the shop again, under the folder's new numbering.
    await part('INBOX', 'headers:2:1', [SHOP('n1', 40)], true);
    await asA((d) => endScan(d, A, MAPPING_A, { state: 'finished', now: new Date() }));
    const [again] = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    expect(again).toMatchObject({ id: shop.id, messages: 1, lastRef: 'n1', mark: 'stopped' });
  });

  it('writes nothing of a scan into a list of another yes: taken back and given again, it is another list', async () => {
    const first = (await yes()).list;
    // A scan began under that yes. The person deletes the list and says yes again while a part is read.
    await asA((d) => deleteCorrespondentList(d, A, MAPPING_A));
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = (await yes()).list;
    expect(second.consentedAt.getTime()).not.toBe(first.consentedAt.getTime());

    const late = { folder: 'INBOX', cursor: 'headers:1:500', tallies: tallies([SHOP('m1', 1)]), messagesRead: 500, folderDone: true, now: new Date() };
    expect(await asA((d) => writeScanPart(d, A, MAPPING_A, late, first.consentedAt))).toBe(false);
    expect(await asA((d) => recountFromZero(d, A, MAPPING_A, new Date(), first.consentedAt))).toBe(false);
    expect(await asA((d) => endScan(d, A, MAPPING_A, { state: 'finished', now: new Date() }, first.consentedAt))).toBe(false);
    // The new list is as its yes left it: no cursor that would skip mail it never counted, and no end it did not reach.
    expect(await asA((d) => readCorrespondentList(d, A, MAPPING_A))).toMatchObject({
      folderCursors: {},
      messagesRead: 0,
      scanState: 'never',
      scanEndedAt: null,
    });
    expect(await asA((d) => readCorrespondents(d, A, MAPPING_A))).toEqual([]);

    // Under its own yes, the same part is written.
    expect(await asA((d) => writeScanPart(d, A, MAPPING_A, late, second.consentedAt))).toBe(true);
    expect(await asA((d) => endScan(d, A, MAPPING_A, { state: 'finished', now: new Date() }, second.consentedAt))).toBe(true);
    expect(await asA((d) => readCorrespondentList(d, A, MAPPING_A))).toMatchObject({ messagesRead: 500, scanState: 'finished' });
  });

  it('keeps who stamped the messages read, adds each part’s, and empties them with a count from zero', async () => {
    await yes();
    const withStamps = (stamps: Record<string, number>, cursor: string) =>
      asA((d) =>
        writeScanPart(d, A, MAPPING_A, { folder: 'INBOX', cursor, tallies: [], messagesRead: 10, stamps, folderDone: false, now: new Date() }),
      );
    await withStamps({ 'mx.old.example': 9, '': 1 }, 'headers:1:10');
    await withStamps({ 'mx.old.example': 10 }, 'headers:1:20');
    expect((await asA((d) => readCorrespondentList(d, A, MAPPING_A)))!.stampCounts).toEqual({ 'mx.old.example': 19, '': 1 });
    await asA((d) => recountFromZero(d, A, MAPPING_A, new Date()));
    expect((await asA((d) => readCorrespondentList(d, A, MAPPING_A)))!.stampCounts).toEqual({});
  });

  it('does not keep a sender for a mark that was taken off again', async () => {
    await yes();
    await part('INBOX', 'headers:1:3', [SHOP('m1', 1), BANK('m2', 2)]);
    const rows = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    const shop = rows.find((s) => s.senderKey === 'list:news.shop.example')!;
    const bank = rows.find((s) => s.senderKey === 'auto:bank.example')!;
    const mark = (id: string, action: 'stopped' | 'cleared') =>
      asA((d) => recordCorrespondentAction(d, A, MAPPING_A, id, { action, by: BY }));
    await mark(shop.id, 'stopped');
    await mark(shop.id, 'cleared');
    await mark(bank.id, 'stopped');
    // A count from zero keeps what is marked now, not what once was.
    await asA((d) => recountFromZero(d, A, MAPPING_A, new Date()));
    expect((await asA((d) => readCorrespondents(d, A, MAPPING_A))).map((s) => s.senderKey)).toEqual(['auto:bank.example']);
    // And a finished count that did not find the bank again keeps it for its mark, until that is taken off too.
    await asA((d) => endScan(d, A, MAPPING_A, { state: 'finished', now: new Date() }));
    expect(await asA((d) => readCorrespondents(d, A, MAPPING_A))).toHaveLength(1);
    await mark(bank.id, 'cleared');
    await asA((d) => endScan(d, A, MAPPING_A, { state: 'finished', now: new Date() }));
    expect(await asA((d) => readCorrespondents(d, A, MAPPING_A))).toEqual([]);
  });

  it('a finished count deletes what it did not find and nobody marked, and a stopped one deletes nothing', async () => {
    await yes();
    await part('INBOX', 'headers:1:3', [SHOP('m1', 1), BANK('m2', 2)]);
    const all = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    const bank = all.find((s) => s.senderKey === 'auto:bank.example')!;
    await asA((d) => recordCorrespondentAction(d, A, MAPPING_A, bank.id, { action: 'kept', by: BY }));
    await asA((d) => recountFromZero(d, A, MAPPING_A, new Date()));
    await part('INBOX', 'headers:2:1', [SHOP('n1', 40)]);

    await asA((d) => endScan(d, A, MAPPING_A, { state: 'stopped', because: 'time', now: new Date('2026-12-25T23:50:00Z') }));
    let list = await asA((d) => readCorrespondentList(d, A, MAPPING_A));
    expect(list).toMatchObject({ scanState: 'stopped', stoppedBecause: 'time' });
    expect((await asA((d) => readCorrespondents(d, A, MAPPING_A))).map((s) => s.senderKey).sort()).toEqual([
      'auto:bank.example',
      'list:news.shop.example',
    ]);

    await asA((d) => endScan(d, A, MAPPING_A, { state: 'finished', now: new Date('2026-12-26T00:10:00Z') }));
    list = await asA((d) => readCorrespondentList(d, A, MAPPING_A));
    expect(list).toMatchObject({ scanState: 'finished', stoppedBecause: null });
    // The bank was not found again, and it stays, because the person marked it.
    expect((await asA((d) => readCorrespondents(d, A, MAPPING_A))).map((s) => [s.senderKey, s.messages]).sort()).toEqual([
      ['auto:bank.example', 0],
      ['list:news.shop.example', 1],
    ]);
  });

  it('starts one scan at a time, and lets a scan whose run died be started again', async () => {
    await yes();
    const now = new Date('2026-12-25T23:00:00Z');
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, now))).toBe('queued');
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, new Date(now.getTime() + 60_000)))).toBe('under_way');
    const began = await asA((d) => beginScan(d, A, MAPPING_A, { now, periodFrom: new Date('2025-12-25T23:00:00Z'), foldersTotal: 4 }));
    expect(began).toMatchObject({ scanState: 'reading', foldersTotal: 4, foldersRead: 0 });
    expect(began!.periodFrom?.toISOString()).toBe('2025-12-25T23:00:00.000Z');
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, new Date(now.getTime() + 30 * 60_000)))).toBe('under_way');
    // Untouched for longer than a run can live: its run died, and a new one may start.
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, new Date(now.getTime() + 80 * 60_000)))).toBe('queued');
    // The period is the first scan's, whatever a later one says.
    const later = await asA((d) => beginScan(d, A, MAPPING_A, { now, periodFrom: new Date('2026-06-01T00:00:00Z'), foldersTotal: 5 }));
    expect(later!.periodFrom?.toISOString()).toBe('2025-12-25T23:00:00.000Z');
  });

  /**
   * A READING BEGINS ONLY ON A ROW A PRESS MARKED. A job can wait on its
   * queue while the list it was pressed for is deleted and a yes is given
   * again; it then found a row, and read a mailbox under a yes nobody had
   * pressed a scan for. `queued` is the press's mark, and `reading` is a run
   * that was cut short and is tried again.
   */
  it('begins a reading only where a scan was asked for', async () => {
    await yes();
    const now = new Date('2026-12-25T23:00:00Z');
    const begin = () => asA((d) => beginScan(d, A, MAPPING_A, { now, periodFrom: new Date('2025-12-25T23:00:00Z'), foldersTotal: 2 }));
    const state = async () => (await asA((d) => readCorrespondentList(d, A, MAPPING_A)))!.scanState;

    // A yes alone: nobody pressed.
    expect(await begin()).toBeNull();
    expect(await state()).toBe('never');

    await asA((d) => markScanQueued(d, A, MAPPING_A, now));
    expect(await begin()).toMatchObject({ scanState: 'reading' });
    // Cut short and tried again: the same reading.
    expect(await begin()).toMatchObject({ scanState: 'reading' });

    for (const end of [
      { state: 'finished', now } as const,
      { state: 'stopped', because: 'failed', now } as const,
      { state: 'stopped', because: 'time', now } as const,
    ]) {
      await asA((d) => endScan(d, A, MAPPING_A, end));
      expect(await begin(), end.state).toBeNull();
      expect(await state()).toBe(end.state);
    }
  });

  // The queue hands out one scan at a time across every organisation, and one
  // may read for fifty minutes: a scan with two before it waited past the 75
  // minutes a reading is believed for, was shown as stopped, and could be
  // pressed again while its job was still on the queue.
  it('believes a scan that waits for four hours, and one that reads for 75 minutes', async () => {
    await yes();
    const at = (minutes: number) => new Date(Date.parse('2026-12-25T23:00:00Z') + minutes * 60_000);
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, at(0)))).toBe('queued');
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, at(80)))).toBe('under_way');
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, at(239)))).toBe('under_way');
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, at(240)))).toBe('queued');

    await asA((d) => beginScan(d, A, MAPPING_A, { now: at(240), periodFrom: at(0), foldersTotal: 1 }));
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, at(240 + 74)))).toBe('under_way');
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, at(240 + 75)))).toBe('queued');
  });

  it('keeps a scan that waits under an operator’s hold waiting, however long the hold', async () => {
    const at = (minutes: number) => new Date(Date.parse('2026-12-25T23:00:00Z') + minutes * 60_000);
    // No list, or a list nobody pressed a scan for: nothing waits.
    expect(await asA((d) => waitUnderAHold(d, A, MAPPING_A, at(0)))).toBe(false);
    await yes();
    expect(await asA((d) => waitUnderAHold(d, A, MAPPING_A, at(0)))).toBe(false);

    await asA((d) => markScanQueued(d, A, MAPPING_A, at(0)));
    // Asked again every five minutes for five hours: past what a wait is believed for.
    for (let minutes = 5; minutes <= 300; minutes += 5) {
      expect(await asA((d) => waitUnderAHold(d, A, MAPPING_A, at(minutes)))).toBe(true);
    }
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, at(301)))).toBe('under_way');
    const waiting = (await asA((d) => readCorrespondentList(d, A, MAPPING_A)))!;
    expect(waiting).toMatchObject({ scanState: 'queued', stoppedBecause: null });
    // The press's own moment is not moved by the waiting.
    expect(waiting.scanStartedAt).toEqual(at(0));

    // A run that was reading when it was cut short, and found a hold at its next attempt: it waits too.
    await asA((d) => beginScan(d, A, MAPPING_A, { now: at(301), periodFrom: at(0), foldersTotal: 1 }));
    expect(await asA((d) => waitUnderAHold(d, A, MAPPING_A, at(302)))).toBe(true);
    expect((await asA((d) => readCorrespondentList(d, A, MAPPING_A)))!.scanState).toBe('queued');
    // Another organisation's handle touches nothing here.
    expect(await asB((d) => waitUnderAHold(d, A, MAPPING_A, at(303)))).toBe(false);

    await asA((d) => endScan(d, A, MAPPING_A, { state: 'finished', now: at(304) }));
    expect(await asA((d) => waitUnderAHold(d, A, MAPPING_A, at(305)))).toBe(false);
  });

  it('goes on by itself only from the stops it is told, with its cursors and the press’s moment kept', async () => {
    await yes();
    const pressedAt = new Date('2026-12-25T23:00:00Z');
    const later = new Date('2026-12-25T23:50:00Z');
    await asA((d) => markScanQueued(d, A, MAPPING_A, pressedAt));
    await asA((d) => beginScan(d, A, MAPPING_A, { now: pressedAt, periodFrom: new Date('2025-12-25T23:00:00Z'), foldersTotal: 2 }));
    await part('INBOX', 'headers:1:3', [SHOP('m1', 1)], true);
    const again = (from: Parameters<typeof requeueStoppedScan>[4]) => asA((d) => requeueStoppedScan(d, A, MAPPING_A, later, from));

    // Still reading: nothing to go on from.
    expect(await again(['time', 'held'])).toBe(false);

    await asA((d) => endScan(d, A, MAPPING_A, { state: 'stopped', because: 'time', now: later }));
    // Not from a stop it was not told, and never from none.
    expect(await again(['failed'])).toBe(false);
    expect(await again([])).toBe(false);
    expect(await asB((d) => requeueStoppedScan(d, A, MAPPING_A, later, ['time']))).toBe(false);
    expect((await asA((d) => readCorrespondentList(d, A, MAPPING_A)))!.scanState).toBe('stopped');

    expect(await again(['time', 'held'])).toBe(true);
    const waiting = (await asA((d) => readCorrespondentList(d, A, MAPPING_A)))!;
    expect(waiting).toMatchObject({
      scanState: 'queued',
      stoppedBecause: null,
      scanEndedAt: null,
      folderCursors: { INBOX: 'headers:1:3' },
      messagesRead: 1,
    });
    // The same reading: the pace on Free counts it from the press, once.
    expect(waiting.scanStartedAt).toEqual(pressedAt);
    // Once: it waits now, and is no stop any more.
    expect(await again(['time', 'held'])).toBe(false);

    // A stop that is an answer, or a finished reading, is never gone on with.
    for (const end of [
      { state: 'stopped', because: 'access_ended', now: later } as const,
      { state: 'stopped', because: 'source_cannot', now: later } as const,
      { state: 'finished', now: later } as const,
    ]) {
      await asA((d) => endScan(d, A, MAPPING_A, end));
      expect(await again(['time', 'held', 'source_refused', 'failed'])).toBe(false);
    }
  });

  // An appliance is one process: after a restart nothing of the scheduler
  // that held a scan is left, and nothing else would end its row.
  it('says a scan that a restart cut short was interrupted, and leaves every other row alone', async () => {
    const at = new Date('2026-12-25T23:00:00Z');
    const restart = new Date('2026-12-25T23:10:00Z');
    await yes();
    await asA((d) => giveConsent(d, A, MAPPING_A2, { by: BY, notice: NOTICE }));
    await asB((d) => giveConsent(d, B, MAPPING_B, { by: 'b', notice: NOTICE }));
    // One reading, one finished, and another organisation's waiting.
    await asA((d) => markScanQueued(d, A, MAPPING_A, at));
    await asA((d) => beginScan(d, A, MAPPING_A, { now: at, periodFrom: at, foldersTotal: 2 }));
    await part('INBOX', 'headers:1:3', [SHOP('m1', 1)], true);
    await asA((d) => markScanQueued(d, A, MAPPING_A2, at));
    await asA((d) => endScan(d, A, MAPPING_A2, { state: 'finished', now: at }));
    await asB((d) => markScanQueued(d, B, MAPPING_B, at));

    expect(await asA((d) => endScanLeftOpen(d, A, MAPPING_A, restart))).toBe(true);
    const interrupted = (await asA((d) => readCorrespondentList(d, A, MAPPING_A)))!;
    expect(interrupted).toMatchObject({
      scanState: 'stopped',
      stoppedBecause: 'interrupted',
      folderCursors: { INBOX: 'headers:1:3' },
      messagesRead: 1,
    });
    expect(interrupted.scanEndedAt).toEqual(restart);
    // It may be pressed again at once, and goes on from its cursor.
    expect(await asA((d) => markScanQueued(d, A, MAPPING_A, restart))).toBe('queued');

    // A finished one is not open; and nobody ends another organisation's.
    expect(await asA((d) => endScanLeftOpen(d, A, MAPPING_A2, restart))).toBe(false);
    expect((await asA((d) => readCorrespondentList(d, A, MAPPING_A2)))!.scanState).toBe('finished');
    expect(await asA((d) => endScanLeftOpen(d, B, MAPPING_B, restart))).toBe(false);
    expect((await asB((d) => readCorrespondentList(d, B, MAPPING_B)))!.scanState).toBe('queued');
    // A waiting one is open too.
    expect(await asB((d) => endScanLeftOpen(d, B, MAPPING_B, restart))).toBe(true);
    expect(await asB((d) => readCorrespondentList(d, B, MAPPING_B))).toMatchObject({ scanState: 'stopped', stoppedBecause: 'interrupted' });
  });

  /**
   * A MARK IS ITS SENDER'S ORGANISATION'S, BY THE DATABASE (the database's fit
   * review, 2026-12-26). A foreign key is checked past row security. On the
   * sender's id alone it let a row of one organisation name a sender of
   * another, which every other child table here refuses by a key on both.
   * And a mark is history: the application's role adds one, and can neither
   * change nor delete one by itself (a list's deletion takes them, by the
   * cascade).
   */
  it('refuses a mark that names another organisation’s sender, whoever writes it', async () => {
    await yes();
    await part('INBOX', 'headers:1:3', [SHOP('m1', 1)]);
    const [shop] = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    // As the owner of the tables, past row security: the key alone refuses.
    expect(
      await answerTo(
        db.execute(sql`
          INSERT INTO correspondent_action (tenant_id, correspondent_id, action, acted_by)
          VALUES (${B}::uuid, ${shop!.id}::uuid, 'kept', 'somebody-of-b')`),
      ),
    ).toEqual({ code: FOREIGN_KEY_VIOLATION, constraint: 'correspondent_action_correspondent_fkey' });
    const marks = await db.execute(sql`SELECT count(*)::int AS n FROM correspondent_action WHERE correspondent_id = ${shop!.id}::uuid`);
    expect(marks.rows[0]?.n).toBe(0);
  });

  it('lets the application’s role add a mark, and neither change nor delete one', async () => {
    await yes();
    await part('INBOX', 'headers:1:3', [SHOP('m1', 1)]);
    const [shop] = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    await asA((d) => recordCorrespondentAction(d, A, MAPPING_A, shop!.id, { action: 'stopped', by: BY }));
    expect(
      await answerTo(asA((d) => d.execute(sql`UPDATE correspondent_action SET action = 'kept' WHERE tenant_id = ${A}::uuid`))),
    ).toEqual({ code: INSUFFICIENT_PRIVILEGE });
    expect(await answerTo(asA((d) => d.execute(sql`DELETE FROM correspondent_action WHERE tenant_id = ${A}::uuid`)))).toEqual({
      code: INSUFFICIENT_PRIVILEGE,
    });
    // The mark stands, and goes with its list.
    expect((await asA((d) => readCorrespondent(d, A, MAPPING_A, shop!.id)))?.mark).toBe('stopped');
    expect(await asA((d) => deleteCorrespondentList(d, A, MAPPING_A))).toEqual({ deleted: true, senders: 1 });
    const left = await db.execute(sql`SELECT count(*)::int AS n FROM correspondent_action WHERE tenant_id = ${A}::uuid`);
    expect(left.rows[0]?.n).toBe(0);
  });

  it('takes the yes back in one statement that leaves nothing', async () => {
    await yes();
    await part('INBOX', 'headers:1:3', [SHOP('m1', 1), BANK('m2', 2)]);
    const [first] = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    await asA((d) => recordCorrespondentAction(d, A, MAPPING_A, first!.id, { action: 'stopped', by: BY }));

    expect(await asA((d) => deleteCorrespondentList(d, A, MAPPING_A))).toEqual({ deleted: true, senders: 2 });
    for (const table of ['correspondent_list', 'correspondent', 'correspondent_action']) {
      const left = await db.execute(sql.raw(`SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = '${A}'`));
      expect(left.rows[0]?.n, table).toBe(0);
    }
    expect(await asA((d) => deleteCorrespondentList(d, A, MAPPING_A))).toEqual({ deleted: false, senders: 0 });
    // Nothing is read again until a new yes.
    expect(await part('INBOX', 'headers:1:9', [SHOP('m9', 50)])).toBe(false);
  });

  it('goes with its migration when that is deleted', async () => {
    await asA((d) => giveConsent(d, A, MAPPING_A2, { by: BY, notice: NOTICE }));
    await asA((d) =>
      writeScanPart(d, A, MAPPING_A2, { folder: 'INBOX', cursor: 'c', tallies: tallies([SHOP('m1', 1)]), messagesRead: 1, folderDone: true, now: new Date() }),
    );
    await db.execute(sql`DELETE FROM mailbox_mapping WHERE id = ${MAPPING_A2}::uuid`);
    const left = await db.execute(sql`SELECT count(*)::int AS n FROM correspondent WHERE tenant_id = ${A}::uuid`);
    expect(left.rows[0]?.n).toBe(0);
    await seedTenant(A, [MAPPING_A2], '01');
  });

  describe('the 90 days', () => {
    const NOW = new Date('2026-12-25T03:17:00Z');
    const ago = (days: number): string => new Date(NOW.getTime() - days * 86_400_000).toISOString();
    const path = (mappingId: string, tenantId: string, domain: string, state: string, endedAt: string | null) =>
      db.execute(sql`
        INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, ended_at)
        VALUES (${tenantId}::uuid, ${mappingId}::uuid, ${domain}, ${state}, ${endedAt}::timestamptz)`);

    it('deletes a list only when its mailbox’s mail migration finished more than 90 days ago', async () => {
      expect(CORRESPONDENT_LIST_KEPT_DAYS).toBe(90);
      await yes();
      await part('INBOX', 'c', [SHOP('m1', 1)]);
      await asA((d) => giveConsent(d, A, MAPPING_A2, { by: BY, notice: NOTICE }));
      await asB((d) => giveConsent(d, B, MAPPING_B, { by: 'b', notice: NOTICE }));

      // A's first mailbox finished 91 days ago; its second 89 days ago; B's mail is kept copying,
      // and only its calendar ended long ago.
      await path(MAPPING_A, A, 'email', 'done', ago(91));
      await path(MAPPING_A2, A, 'email', 'done', ago(89));
      await path(MAPPING_B, B, 'email', 'continuous', null);
      await path(MAPPING_B, B, 'calendar', 'done', ago(400));

      // The day the doors count the 90 days from (`listTermOver`) is the day
      // this clean-up counts from: the end of the MAIL data type, once it is
      // done. Not a calendar's end, not a mail migration that is kept
      // copying, and never another organisation's row.
      expect((await asA((d) => readMailMigrationEnd(d, A, MAPPING_A)))?.toISOString()).toBe(ago(91));
      expect((await asA((d) => readMailMigrationEnd(d, A, MAPPING_A2)))?.toISOString()).toBe(ago(89));
      expect(await asB((d) => readMailMigrationEnd(d, B, MAPPING_B))).toBeNull();
      expect(await asB((d) => readMailMigrationEnd(d, B, MAPPING_A))).toBeNull();
      expect(await asB((d) => readMailMigrationEnd(d, A, MAPPING_A))).toBeNull();

      const pruned = await pruneCorrespondentLists(db, NOW);
      expect(pruned.deleted).toBe(1);
      expect(pruned.cutoff.toISOString()).toBe(ago(90));
      expect(await asA((d) => readCorrespondentList(d, A, MAPPING_A))).toBeNull();
      expect(await asA((d) => readCorrespondents(d, A, MAPPING_A))).toEqual([]);
      expect(await asA((d) => readCorrespondentList(d, A, MAPPING_A2))).not.toBeNull();
      expect(await asB((d) => readCorrespondentList(d, B, MAPPING_B))).not.toBeNull();
      // A second night finds nothing more.
      expect((await pruneCorrespondentLists(db, NOW)).deleted).toBe(0);
    });

    it('keeps the list of a mailbox whose mail was cut over and not ended', async () => {
      await yes();
      await path(MAPPING_A, A, 'email', 'cutover', ago(200));
      expect((await pruneCorrespondentLists(db, NOW)).deleted).toBe(0);
    });
  });

  /**
   * A LIST MADE FROM AN ACCOUNT (migration 0079; workplan 0188 §12). The
   * owner: *"I want to use this new features after a mailbox was added as an
   * account. So, even before it was added within a migration."* A list's key
   * is the id of what it hangs on: a migration, or an account that is in no
   * migration. The row says which, the database holds that it is exactly one,
   * and a list moves from its account into the migration that account is put
   * into, with everything the person did.
   */
  describe('a list made from an account', () => {
    const yesFor = (by = BY) => asA((d) => giveConsent(d, A, ACCOUNT_A, { by, notice: NOTICE }, 'account'));
    const partOf = (anchor: string, messages: MessageRead[]) =>
      asA((d) =>
        writeScanPart(d, A, anchor, {
          folder: 'INBOX',
          cursor: 'headers:1:5',
          tallies: tallies(messages),
          messagesRead: messages.length,
          folderDone: false,
          now: new Date('2026-12-26T23:00:00Z'),
        }),
      );
    const rowOf = async (anchor: string) =>
      (
        await db.execute(
          sql`SELECT anchor_id, mapping_id, connection_id, consented_by FROM correspondent_list WHERE tenant_id = ${A}::uuid AND anchor_id = ${anchor}::uuid`,
        )
      ).rows[0];

    it('hangs on the account, is read and written by the account’s id, and goes with the account', async () => {
      const first = await yesFor();
      expect(first.given).toBe(true);
      expect(first.list).toMatchObject({ anchorId: ACCOUNT_A, of: 'account', consentedBy: BY, scanState: 'never' });
      expect(await rowOf(ACCOUNT_A)).toEqual({ anchor_id: ACCOUNT_A, mapping_id: null, connection_id: ACCOUNT_A, consented_by: BY });
      // A migration's list still hangs on its migration.
      await yes();
      expect(await rowOf(MAPPING_A)).toEqual({ anchor_id: MAPPING_A, mapping_id: MAPPING_A, connection_id: null, consented_by: BY });
      expect((await asA((d) => readCorrespondentList(d, A, MAPPING_A)))?.of).toBe('migration');

      expect(await partOf(ACCOUNT_A, [SHOP('m1', 1), BANK('m2', 2), FRIEND('m3', 3)])).toBe(true);
      const senders = await asA((d) => readCorrespondents(d, A, ACCOUNT_A));
      expect(senders.map((sender) => sender.domain).sort()).toEqual(['bank.example', 'shop.example']);
      expect(await asA((d) => readConsentedAnchors(d, A, BY))).toEqual([ACCOUNT_A, MAPPING_A]);
      // The other mailbox's list has none of it.
      expect(await asA((d) => readCorrespondents(d, A, MAPPING_A))).toEqual([]);

      // Deleting the account deletes its list and its senders, and nothing of the migration's.
      await db.delete(schemaPg.connection).where(sql`id = ${ACCOUNT_A}::uuid`);
      expect(await asA((d) => readCorrespondentList(d, A, ACCOUNT_A))).toBeNull();
      expect((await db.execute(sql`SELECT count(*)::int AS n FROM correspondent WHERE tenant_id = ${A}::uuid`)).rows[0]?.n).toBe(0);
      expect(await asA((d) => readCorrespondentList(d, A, MAPPING_A))).not.toBeNull();
      await seedAccounts();
    });

    it('is another organisation’s to neither read nor write, and hangs on no account of theirs', async () => {
      await yesFor();
      await partOf(ACCOUNT_A, [SHOP('m1', 1)]);
      expect(await asB((d) => readCorrespondentList(d, A, ACCOUNT_A))).toBeNull();
      expect(await asB((d) => readCorrespondents(d, A, ACCOUNT_A))).toEqual([]);
      // Their own yes for our account is refused by row security, whichever organisation it names.
      expect(await answerTo(asB((d) => giveConsent(d, A, ACCOUNT_A, { by: 'b', notice: NOTICE }, 'account')))).toMatchObject({
        code: INSUFFICIENT_PRIVILEGE,
      });
      // And a list of theirs cannot hang on an account that is not there for them.
      expect(await answerTo(asB((d) => giveConsent(d, B, MAPPING_A, { by: 'b', notice: NOTICE }, 'account')))).toMatchObject({
        code: FOREIGN_KEY_VIOLATION,
        constraint: 'correspondent_list_connection_id_fkey',
      });
    });

    it('the database refuses a list that hangs on both, on neither, or under a key that is not what it hangs on', async () => {
      const insert = (anchor: string, mapping: string | null, connection: string | null) =>
        answerTo(
          db.execute(sql`
            INSERT INTO correspondent_list (tenant_id, anchor_id, mapping_id, connection_id, consented_by, notice)
            VALUES (${A}::uuid, ${anchor}::uuid, ${mapping}::uuid, ${connection}::uuid, ${BY}, ${NOTICE})`),
        );
      const refused = { code: CHECK_VIOLATION, constraint: 'correspondent_list_anchor_check' };
      expect(await insert(MAPPING_A, MAPPING_A, ACCOUNT_A)).toEqual(refused);
      expect(await insert(MAPPING_A, null, null)).toEqual(refused);
      expect(await insert(MAPPING_A, MAPPING_A2, null)).toEqual(refused);
      expect(await insert(MAPPING_A, null, ACCOUNT_A)).toEqual(refused);
      expect(await insert(ACCOUNT_A, null, ACCOUNT_A)).toBe('taken');
      expect(await insert(MAPPING_A, MAPPING_A, null)).toBe('taken');
    });

    it('moves into the migration its account is put into, with its senders and what was marked', async () => {
      const made = await yesFor();
      await partOf(ACCOUNT_A, [SHOP('m1', 1), BANK('m2', 2)]);
      const [bank, shop] = (await asA((d) => readCorrespondents(d, A, ACCOUNT_A))).sort((a, b) => a.domain.localeCompare(b.domain));
      await asA((d) => recordCorrespondentAction(d, A, ACCOUNT_A, shop!.id, { action: 'stopped', by: BY }));

      expect(await asA((d) => moveAccountListIntoMigration(d, A, { connectionId: ACCOUNT_A, mappingId: MAPPING_A2, by: BY }))).toBe(true);

      // One row, the migration's now: nothing is left on the account.
      expect(await asA((d) => readCorrespondentList(d, A, ACCOUNT_A))).toBeNull();
      expect(await asA((d) => readCorrespondents(d, A, ACCOUNT_A))).toEqual([]);
      expect(await rowOf(MAPPING_A2)).toEqual({ anchor_id: MAPPING_A2, mapping_id: MAPPING_A2, connection_id: null, consented_by: BY });
      const list = await asA((d) => readCorrespondentList(d, A, MAPPING_A2));
      expect(list).toMatchObject({ of: 'migration', messagesRead: 2, folderCursors: { INBOX: 'headers:1:5' } });
      // The yes is the same yes: its day did not move.
      expect(list!.consentedAt.getTime()).toBe(made.list.consentedAt.getTime());
      // The same senders, by the same ids, and the mark with them.
      const moved = (await asA((d) => readCorrespondents(d, A, MAPPING_A2))).sort((a, b) => a.domain.localeCompare(b.domain));
      expect(moved.map((sender) => [sender.id, sender.mark])).toEqual([
        [bank!.id, null],
        [shop!.id, 'stopped'],
      ]);
      // And it goes with the migration from here on, as every migration's list does.
      await db.delete(schemaPg.mailboxMapping).where(sql`id = ${MAPPING_A2}::uuid`);
      expect(await asA((d) => readCorrespondentList(d, A, MAPPING_A2))).toBeNull();
      expect((await db.execute(sql`SELECT count(*)::int AS n FROM correspondent WHERE tenant_id = ${A}::uuid`)).rows[0]?.n).toBe(0);
      await seedTenant(A, [MAPPING_A2], '01');
    });

    it('does not move somebody else’s list, one that is being read, or onto a migration that has its own', async () => {
      const move = (by: string, mappingId: string = MAPPING_A2) =>
        asA((d) => moveAccountListIntoMigration(d, A, { connectionId: ACCOUNT_A, mappingId, by }));
      await yesFor();
      // Somebody else's: it stays where it is.
      expect(await move('somebody-else')).toBe(false);
      // Being read: a part writes by the account's key, and must go on finding its row.
      expect(await asA((d) => markScanQueued(d, A, ACCOUNT_A, new Date()))).toBe('queued');
      expect(await move(BY)).toBe(false);
      expect(await partOf(ACCOUNT_A, [SHOP('m1', 1)])).toBe(true);
      // The migration has a list of its own: neither is overwritten.
      await asA((d) => endScanLeftOpen(d, A, ACCOUNT_A, new Date()));
      await yes();
      expect(await move(BY, MAPPING_A)).toBe(false);
      expect((await asA((d) => readCorrespondentList(d, A, ACCOUNT_A)))?.of).toBe('account');
      expect(await asA((d) => readCorrespondents(d, A, MAPPING_A))).toEqual([]);
      // No list on the account: nothing to move.
      await asA((d) => deleteCorrespondentList(d, A, ACCOUNT_A));
      expect(await move(BY)).toBe(false);
    });

    it('is deleted 90 days after its yes, whatever any migration came to', async () => {
      const NOW = new Date('2026-12-25T03:17:00Z');
      const ago = (days: number): string => new Date(NOW.getTime() - days * 86_400_000).toISOString();
      const yesOn = (anchor: string, at: string) =>
        db.execute(sql`UPDATE correspondent_list SET consented_at = ${at}::timestamptz WHERE anchor_id = ${anchor}::uuid`);
      await yesFor();
      await asB((d) => giveConsent(d, B, ACCOUNT_B, { by: 'b', notice: NOTICE }, 'account'));
      // A migration's list of the same age is not an account's: its 90 days have not begun.
      await yes();
      await yesOn(ACCOUNT_A, ago(91));
      await yesOn(ACCOUNT_B, ago(89));
      await yesOn(MAPPING_A, ago(400));

      const pruned = await pruneCorrespondentLists(db, NOW);
      expect(pruned.deleted).toBe(1);
      expect(await asA((d) => readCorrespondentList(d, A, ACCOUNT_A))).toBeNull();
      expect(await asB((d) => readCorrespondentList(d, B, ACCOUNT_B))).not.toBeNull();
      expect(await asA((d) => readCorrespondentList(d, A, MAPPING_A))).not.toBeNull();
      expect((await pruneCorrespondentLists(db, NOW)).deleted).toBe(0);
    });

    it('is named in the audit log by its account’s id, never as a migration', async () => {
      await yesFor();
      await asA((d) => recordCorrespondentEvent(d, A, ACCOUNT_A, BY, { what: 'consent', notice: NOTICE }, 'account'));
      const [logged] = (await db.execute(sql`SELECT detail FROM audit_log WHERE tenant_id = ${A}::uuid`)).rows;
      expect(logged?.detail).toEqual({ connectionId: ACCOUNT_A, notice: NOTICE });
    });
  });

  it('records who did what by ids only, never by a sender’s name', async () => {
    await yes();
    await part('INBOX', 'c', [SHOP('m1', 1)]);
    const [shop] = await asA((d) => readCorrespondents(d, A, MAPPING_A));
    await asA(async (d) => {
      await recordCorrespondentEvent(d, A, MAPPING_A, BY, { what: 'consent', notice: NOTICE });
      await recordCorrespondentEvent(d, A, MAPPING_A, BY, { what: 'scan' });
      await recordCorrespondentEvent(d, A, MAPPING_A, BY, { what: 'marked', correspondentId: shop!.id, action: 'stopped' });
      await recordCorrespondentEvent(d, A, MAPPING_A, BY, { what: 'deleted', senders: 1 });
    });
    const logged = await db.execute(sql`SELECT action, entity, detail FROM audit_log WHERE tenant_id = ${A}::uuid ORDER BY at, action`);
    expect(logged.rows.map((r) => r.action).sort()).toEqual([
      'correspondent.marked',
      'correspondent_list.consented',
      'correspondent_list.deleted',
      'correspondent_list.scan_started',
    ]);
    const text = JSON.stringify(logged.rows);
    expect(text).not.toMatch(/shop\.example|The Shop|news\.shop/);
    expect(text).toContain(MAPPING_A);
    expect(text).toContain(shop!.id);
  });
});
