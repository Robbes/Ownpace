// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A MAIL IN TWO FOLDERS HAS A ROW FOR EACH COPY, against a real database (0092 T13, 2026-12-31).
 *
 * The pass is held to it in `packages/core/src/a-mail-in-two-folders.unit.test.ts`, on a ledger in
 * memory. This holds the real one to the same, on PGlite as `app_user`, through the real migrations:
 * the rows and what finds them again, a folder's cursor taken away alone, and the check that ends a
 * migration, whose target knows a mail by its Message-ID and lists it once for every copy.
 *
 * UUID family 00920013-e29b-41d4-a716-4466554413XX, unused elsewhere in the repo.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createRealVerificationDeps, runShadowPass } from '@openmig/core';
import { asMappingId, asTenantId, naturalKeyHash, placeKeyHash, type TargetEntry, type TargetReindexer } from '@openmig/shared';
import { MemorySource, MemoryTarget } from '../../core/src/__testing__/memory.ts';
import { createLedgerVerificationReader, pgliteDriver, PgCursorStore, PgLedger, runMigrations, withTenant } from './index.ts';
import type { LedgerDriver } from './index.ts';
import type { PgDatabase } from './db-types.ts';

const P = '00920013-e29b-41d4-a716-4466554413';
const TENANT = asTenantId(`${P}01`);
const MAPPING = asMappingId(`${P}31`);
const ME = '<to-myself@example.org>';
const KEY = naturalKeyHash(ME);
const IN_SENT = placeKeyHash(KEY, 'Sent');

let driver: LedgerDriver;
const db = <T>(run: (handle: PgDatabase) => Promise<T>): Promise<T> => withTenant(driver, TENANT, run);

async function sql(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'two folders']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','imap','m','{}'::jsonb,'connected')`,
    [`${P}11`, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','m@example.invalid')`,
    [`${P}21`, TENANT, `${P}11`],
  );
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [
    MAPPING,
    TENANT,
    `${P}21`,
  ]);
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});
beforeEach(async () => {
  await sql('DELETE FROM item WHERE tenant_id = $1', [TENANT]);
  await sql('DELETE FROM cursor WHERE tenant_id = $1', [TENANT]);
});

function mailbox() {
  const source = new MemorySource();
  const add = (folderPath: string, messageId: string) =>
    source.add({ folderPath, messageId, rfc822: `Message-ID: ${messageId}\r\nSubject: ${messageId.slice(1, 6)}\r\n\r\nbody` });
  add('INBOX', '<from-somebody@example.org>');
  add('INBOX', ME);
  add('Sent', ME);
  add('Sent', '<to-somebody@example.org>');
  return { source, add };
}

const pass = (source: MemorySource, target: MemoryTarget) =>
  db((handle) =>
    runShadowPass({
      tenantId: TENANT,
      mappingId: MAPPING,
      source,
      target,
      ledger: new PgLedger(handle),
      cursors: new PgCursorStore(handle),
      concurrency: 1,
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
    }),
  );

/** The check, over what the target lists: `change` leaves out, adds or renumbers. */
const check = (target: MemoryTarget, change: (entries: TargetEntry[]) => TargetEntry[] = (entries) => entries) =>
  db(async (handle) => {
    const entries: TargetEntry[] = [];
    for await (const entry of target.listEntries()) entries.push({ ...entry, sizeBytes: 80 });
    const targetReindexer: TargetReindexer = {
      async *listEntries() {
        yield* change(entries);
      },
      contentHashFor: async () => undefined,
    };
    const deps = createRealVerificationDeps({
      tenantId: TENANT,
      mappingId: MAPPING,
      config: { minSampleSize: 0 } as never,
      targetReindexer,
      verificationReader: createLedgerVerificationReader({ db: handle }),
    });
    return {
      source: await deps.getSourceCount('mail'),
      target: await deps.getTargetCount('mail'),
      missing: (await deps.findMissingOnTarget('mail')).map(({ id }) => id),
      extra: (await deps.findExtraOnTarget!('mail')).length,
      bytes: await deps.getTotalBytesTarget?.('mail'),
    };
  });

describe('a mail in two folders, in the real ledger', () => {
  it('has a row for each copy, and each is found again', async () => {
    const { source } = mailbox();
    const target = new MemoryTarget();
    expect(await pass(source, target)).toMatchObject({ scanned: 4, created: 4, moved: 0 });
    await db(async (handle) => {
      const ledger = new PgLedger(handle);
      const first = (await ledger.find(TENANT, MAPPING, 'email', KEY))!;
      const further = (await ledger.find(TENANT, MAPPING, 'email', IN_SENT))!;
      expect(first).toMatchObject({ collection: 'INBOX', status: 'copied' });
      expect(first.placeOf).toBeUndefined();
      expect(further).toMatchObject({ collection: 'Sent', status: 'copied', placeOf: KEY, naturalKey: 'to-myself@example.org' });
      expect(await ledger.placesOf(TENANT, MAPPING, 'email', [KEY, naturalKeyHash('<from-somebody@example.org>')])).toEqual([further]);
      expect(await ledger.placesOf(TENANT, MAPPING, 'email', [])).toEqual([]);
      expect(await ledger.placesOf(TENANT, MAPPING, 'calendar', [KEY])).toEqual([]);
    });
    expect(await pass(source, target)).toMatchObject({ created: 0, moved: 0 });
  });

  it('a draft told as moved when it was sent is found again, though its owner had left that move, and the mail comes', async () => {
    const { source } = mailbox();
    const target = new MemoryTarget();
    const writing = '<being-written@example.org>';
    const draft = { folderPath: 'Drafts', messageId: writing, specialUse: 'drafts' as const };
    source.add({ ...draft, rfc822: `Message-ID: ${writing}\r\nSubject: half of it\r\n\r\nDear` });
    await pass(source, target);
    source.expunge(writing, 'Drafts');
    source.add({ folderPath: 'Sent', messageId: writing, rfc822: `Message-ID: ${writing}\r\nSubject: all of it\r\n\r\nDear Jan` });
    const [key, sent] = [naturalKeyHash(writing), placeKeyHash(naturalKeyHash(writing), 'Sent')];
    // As an earlier build left it: told as moved, answered, and the folder's cursor past the mail.
    await db(async (handle) => {
      const ledger = new PgLedger(handle);
      await ledger.recordMove(TENANT, MAPPING, 'email', key, 'Sent');
      expect(await ledger.resolveMove(TENANT, MAPPING, key, 'keep')).toBe(true);
      expect(await ledger.openMoves(TENANT, MAPPING, 'email')).toEqual([]);
      expect(await ledger.openMoves(TENANT, MAPPING, 'email', true)).toEqual([
        { naturalKeyHash: key, itemKeyHash: key, from: 'Drafts', to: 'Sent', decided: true },
      ]);
      const { nextCursor } = await source.listSince({ path: 'Sent', specialUse: 'sent' });
      await new PgCursorStore(handle).set(TENANT, MAPPING, 'Sent', nextCursor);
    });
    expect(await pass(source, target)).toMatchObject({ created: 0 });
    expect(await pass(source, target)).toMatchObject({ created: 1, moved: 0 });
    await db(async (handle) => {
      const ledger = new PgLedger(handle);
      expect(await ledger.find(TENANT, MAPPING, 'email', sent)).toMatchObject({ collection: 'Sent', status: 'copied', displayName: 'all of it' });
      expect(await ledger.openMoves(TENANT, MAPPING, 'email', true)).toEqual([]);
    });
    expect(await pass(source, target)).toMatchObject({ created: 0, moved: 0 });
  });

  it('a move told by an earlier build is asked about again, and taken back once the copy is there', async () => {
    const { source, add } = mailbox();
    const target = new MemoryTarget();
    await pass(source, target);
    // As that build left it: one row, on record as moved to the second folder.
    await db(async (handle) => {
      const ledger = new PgLedger(handle);
      await ledger.recordMove(TENANT, MAPPING, 'email', KEY, 'Sent');
      expect(await ledger.openMoves(TENANT, MAPPING, 'email')).toEqual([
        { naturalKeyHash: KEY, itemKeyHash: KEY, from: 'INBOX', to: 'Sent' },
      ]);
      expect(await ledger.openMoves(TENANT, MAPPING, 'email', true)).toEqual([
        { naturalKeyHash: KEY, itemKeyHash: KEY, from: 'INBOX', to: 'Sent' },
      ]);
    });
    await sql('DELETE FROM item WHERE tenant_id = $1 AND place_of IS NOT NULL', [TENANT]);
    await pass(source, target);
    await db(async (handle) => {
      const cursors = new PgCursorStore(handle);
      expect(await cursors.get(TENANT, MAPPING, 'Sent'), 'that folder is listed in full next').toBeUndefined();
      expect(await cursors.get(TENANT, MAPPING, 'INBOX'), 'and no other').toBeDefined();
    });
    expect(await pass(source, target)).toMatchObject({ created: 0, adopted: 1, moved: 0 });
    await db(async (handle) => {
      expect(await new PgLedger(handle).openMoves(TENANT, MAPPING, 'email')).toEqual([]);
    });
    add('Sent', '<later@example.org>');
    expect(await pass(source, target), 'and the folder is read from its cursor again').toMatchObject({ scanned: 1, created: 1 });
  });

  it('a copy that could not be made keeps its place, and so does a handle that changed', async () => {
    await db(async (handle) => {
      const ledger = new PgLedger(handle);
      const row = {
        tenantId: TENANT,
        mappingId: MAPPING,
        itemType: 'email' as const,
        naturalKeyHash: IN_SENT,
        placeOf: KEY,
        collection: 'Sent',
        contentHash: '',
        targetId: '',
        createdAt: '2026-12-31T00:00:00Z',
        status: 'failed' as const,
      };
      expect(await ledger.recordFailure(row, 'NO [TOOBIG]')).toMatchObject({ placeOf: KEY, status: 'failed' });
      expect(await ledger.recordUpdate({ ...row, placeOf: undefined, targetId: 't1', status: 'copied' })).toMatchObject({ placeOf: KEY });
      await ledger.recordSourceRef(TENANT, MAPPING, 'email', IN_SENT, 'id-2');
      expect(await ledger.findBySourceRef(TENANT, MAPPING, 'email', 'id-2')).toMatchObject({ naturalKeyHash: IN_SENT, placeOf: KEY });
    });
  });

  it('the check counts each copy, and names the one that is gone', async () => {
    const { source } = mailbox();
    const target = new MemoryTarget();
    await pass(source, target);
    const rows = await db(async (handle) => ({
      inbox: (await new PgLedger(handle).find(TENANT, MAPPING, 'email', KEY))!.targetId,
      sent: (await new PgLedger(handle).find(TENANT, MAPPING, 'email', IN_SENT))!.targetId,
    }));

    expect(await check(target)).toMatchObject({ source: 4, target: 4, missing: [], extra: 0, bytes: 320 });
    expect(await check(target, (all) => all.filter((e) => e.targetId !== rows.sent))).toMatchObject({ target: 3, missing: [IN_SENT] });
    expect(await check(target, (all) => all.filter((e) => e.targetId !== rows.inbox))).toMatchObject({ target: 3, missing: [KEY] });
    expect(
      await check(target, (all) => all.map((e, n) => ({ ...e, targetId: `renumbered-${n}` }))),
      'a server that numbered its mail again',
    ).toMatchObject({ target: 4, missing: [], extra: 0 });
    expect(
      await check(target, (all) => [...all, { naturalKey: '<theirs@example.org>', targetId: 'x', mailboxId: 'm', sizeBytes: 1 }]),
    ).toMatchObject({ target: 4, missing: [], extra: 1 });

    // The owner had the first copy removed: what is left is the other, and it is not missing.
    await sql(`UPDATE item SET status = 'tombstoned' WHERE tenant_id = $1 AND natural_key_hash = $2`, [TENANT, KEY]);
    expect(await check(target, (all) => all.filter((e) => e.targetId !== rows.inbox))).toMatchObject({ source: 3, target: 3, missing: [] });
  });

  it('the check knows a server that keeps the message once, and shows it in both folders', async () => {
    const { source } = mailbox();
    const target = new MemoryTarget();
    await pass(source, target);
    // One id for both rows, and one entry in the list.
    await sql(`UPDATE item SET target_ref = '{"id":"only"}'::jsonb WHERE tenant_id = $1 AND natural_key_hash IN ($2,$3)`, [TENANT, KEY, IN_SENT]);
    const once = (all: TargetEntry[]) => {
      const mine = all.find((e) => e.naturalKey === ME)!;
      return [...all.filter((e) => e.naturalKey !== ME), { ...mine, targetId: 'only' }];
    };
    expect(await check(target, once)).toMatchObject({ source: 4, target: 4, missing: [], extra: 0 });
  });
});
