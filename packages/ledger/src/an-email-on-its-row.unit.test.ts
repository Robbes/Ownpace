// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHEN AN EMAIL WAS SENT, ON THE ROW OF ITS COPY (0092 T17, 2027-01-01).
 *
 * Several emails can have one Message-ID, and their date tells them apart. So a row says when the email was sent that its copy
 * was made of. It stands beside the id in `target_ref`, so the database needs no change, and an earlier release reads the id
 * alone. And what an earlier release took for one email in two folders gets a key of its own, with all that was said of it.
 *
 * PGlite as `app_user`, and the in-memory ledger beside it, which other tests take for it: the two give one answer. UUID
 * family 00920172-…, unused elsewhere.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, letterKeyHash, naturalKeyHash, placeKeyHash, type LedgerRecord } from '@openmig/shared';
import { MemoryLedger, verificationReaderOf } from '../../core/src/__testing__/memory.ts';
import { createLedgerVerificationReader, pgliteDriver, PgLedger, runMigrations, withTenant, type LedgerDriver } from './index.ts';

const P = '00920172-e29b-41d4-a716-4466554424';
const TENANT = asTenantId(`${P}01`);
const MAPPING = asMappingId(`${P}02`);
const SCAN = '<scan@printer.example>';
const KEY = naturalKeyHash(SCAN);
const NINE = '2027-01-01T09:00:00.000Z';

let driver: LedgerDriver;
let memory: MemoryLedger;
const sql = async (text: string, params: unknown[] = []) => {
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
};
beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'letters']);
  await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','m','{}'::jsonb,'connected')`, [`${P}11`, TENANT]);
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1,$2,$3,'user')`, [`${P}21`, TENANT, `${P}11`]);
  await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [MAPPING, TENANT, `${P}21`]);
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});
beforeEach(async () => {
  memory = new MemoryLedger();
  await sql('DELETE FROM item WHERE tenant_id = $1', [TENANT]);
});

/** Asks both ledgers, and holds them to one answer. */
async function both<T>(ask: (ledger: PgLedger | MemoryLedger) => Promise<T>): Promise<T> {
  const real = await withTenant(driver, TENANT, (db) => ask(new PgLedger(db)));
  expect(await ask(memory)).toEqual(real);
  return real;
}
const row = (more: Partial<LedgerRecord> = {}): LedgerRecord => ({
  tenantId: TENANT, mappingId: MAPPING, itemType: 'email', naturalKeyHash: KEY, naturalKey: SCAN, collection: 'INBOX', contentHash: 'aa',
  targetId: '41', targetCollection: 'INBOX', createdAt: NINE, sizeBytes: 10, sourceVersion: 'kw:', status: 'copied', sourceRef: 'INBOX:3', sentAt: 100, ...more,
});
const PLACE = placeKeyHash(KEY, 'Scans');
const OWN = letterKeyHash(SCAN, 200);
/** What a row says of its email. */
const of = (key = KEY) =>
  both(async (ledger) => {
    const found = await ledger.find(TENANT, MAPPING, 'email', key);
    return found && {
      sentAt: found.sentAt, sourceRef: found.sourceRef, targetId: found.targetId, targetCollection: found.targetCollection, status: found.status, placeOf: found.placeOf, collection: found.collection,
      reported: found.deletionReportedAt !== undefined, moved: found.movedToCollection,
    };
  });
const writes = (...rows: LedgerRecord[]) =>
  both(async (ledger) => {
    for (const one of rows) await ledger.recordIfAbsent(one);
  });

describe('when an email was sent, on the row of its copy', () => {
  it('is said wherever the row is read, and the id of its copy is what it was', async () => {
    await writes(row(), row({ naturalKeyHash: PLACE, placeOf: KEY, collection: 'Scans', targetId: '42', sourceRef: 'Scans:4' }));
    expect(await of()).toMatchObject({ sentAt: 100, targetId: '41', targetCollection: 'INBOX' });
    expect(await both(async (ledger) => (await ledger.placesOf(TENANT, MAPPING, 'email', [KEY])).map(({ sentAt, targetId }) => [sentAt, targetId]))).toEqual([[100, '42']]);
    expect(await both(async (ledger) => [...(await ledger.findMany(TENANT, MAPPING, 'email', [KEY])).values()].map(({ sentAt }) => sentAt))).toEqual([100]);
    const [raw] = await sql(`SELECT target_ref FROM item WHERE natural_key_hash = $1`, [KEY]);
    expect(raw!.target_ref).toEqual({ id: '41', in: 'INBOX', sent: 100 });
  });

  it('is put down once it is known of a row of an earlier release, and nothing else changes', async () => {
    await writes(row({ sentAt: undefined }), row({ naturalKeyHash: OWN, targetId: '42', sentAt: undefined }));
    const before = await of();
    expect(before).toMatchObject({ sentAt: undefined });
    const [was] = await sql('SELECT updated_at FROM item WHERE natural_key_hash = $1 AND domain = $2', [KEY, 'email']);
    await both(async (ledger) => ledger.recordSentAts(TENANT, MAPPING, 'email', [{ naturalKeyHash: KEY, sentAt: 100 }, { naturalKeyHash: 'nobody’s', sentAt: 1 }, { naturalKeyHash: OWN, sentAt: 200 }]));
    expect([await of(), (await of(OWN))?.sentAt]).toEqual([{ ...before, sentAt: 100 }, 200]);
    expect(await sql('SELECT updated_at FROM item WHERE natural_key_hash = $1 AND domain = $2', [KEY, 'email'])).toEqual([was]);
    await both(async (ledger) => ledger.recordSentAts(TENANT, MAPPING, 'email', []));
  });

  it('is put down of a whole mailbox in a few statements', async () => {
    const keys = Array.from({ length: 450 }, (_, n) => `key ${n}`);
    await withTenant(driver, TENANT, async (db) => {
      const ledger = new PgLedger(db);
      for (const naturalKeyHash of keys) await ledger.recordIfAbsent(row({ naturalKeyHash, sentAt: undefined }));
      await ledger.recordSentAts(TENANT, MAPPING, 'email', keys.map((naturalKeyHash, n) => ({ naturalKeyHash, sentAt: n })));
      const rows = await ledger.findMany(TENANT, MAPPING, 'email', keys);
      expect(keys.map((key) => rows.get(key)?.sentAt)).toEqual(keys.map((_, n) => n));
    });
  });

  it('goes with the id that it stands beside, where a release that does not know of it writes the row anew', async () => {
    await writes(row());
    await both(async (ledger) => void (await ledger.recordUpdate(row({ targetId: '43', sentAt: undefined }))));
    expect(await of()).toMatchObject({ sentAt: undefined, targetId: '43' });
  });

  it('is said of one that could not be copied as well, however often that is tried', async () => {
    const { status: _status, ...failed } = row({ targetId: '', targetCollection: undefined, contentHash: '' });
    for (let tries = 0; tries < 2; tries += 1) await both(async (ledger) => void (await ledger.recordFailure(failed, 'the server is away', { side: 'target' })));
    expect(await of()).toMatchObject({ sentAt: 100, status: 'failed', targetId: '' });
  });
});

describe('a row that was taken for a further folder of one email, and is of another', () => {
  const rename = (now: Parameters<PgLedger['renameItem']>[4], key = PLACE) => both(async (ledger) => ledger.renameItem(TENANT, MAPPING, 'email', key, now));

  it('gets the key of that one, with its copy, and with what was said of it', async () => {
    await writes(row(), row({ naturalKeyHash: PLACE, placeOf: KEY, collection: 'Scans', targetId: '42', sentAt: 200 }));
    await both(async (ledger) => void (await ledger.recordReportedDeletion(TENANT, MAPPING, 'email', PLACE)));
    expect(await rename({ naturalKeyHash: OWN, placeOf: null })).toBe(true);
    expect(await of(OWN)).toMatchObject({ placeOf: undefined, collection: 'Scans', targetId: '42', reported: true });
    expect([await of(PLACE), await both(async (ledger) => (await ledger.placesOf(TENANT, MAPPING, 'email', [KEY])).length)]).toEqual([undefined, 0]);
  });

  it('gets that of a further folder of it, where it has one already', async () => {
    await writes(row({ naturalKeyHash: PLACE, placeOf: KEY, collection: 'Scans' }));
    expect(await rename({ naturalKeyHash: placeKeyHash(OWN, 'Scans'), placeOf: OWN })).toBe(true);
    expect(await both(async (ledger) => (await ledger.placesOf(TENANT, MAPPING, 'email', [OWN])).map(({ collection }) => collection))).toEqual(['Scans']);
  });

  it('goes along as well where its copy was removed on its owner’s word: otherwise it would be copied again', async () => {
    await writes(row({ naturalKeyHash: PLACE, placeOf: KEY, collection: 'Scans' }));
    await both(async (ledger) => void (await ledger.recordReportedDeletion(TENANT, MAPPING, 'email', PLACE)));
    await both(async (ledger) => void (await ledger.applyDeletion(TENANT, MAPPING, 'email', PLACE)));
    expect(await rename({ naturalKeyHash: OWN, placeOf: null })).toBe(true);
    expect(await of(OWN)).toMatchObject({ status: 'tombstoned' });
  });

  it('keeps its own where that key is another row’s', async () => {
    await writes(row({ naturalKeyHash: PLACE, placeOf: KEY, collection: 'Scans' }), row({ naturalKeyHash: OWN, targetId: '50' }));
    expect(await rename({ naturalKeyHash: OWN, placeOf: null })).toBe(false);
    expect([(await of(PLACE))?.targetId, (await of(OWN))?.targetId]).toEqual(['41', '50']);
  });
});

it('a row can lose the number that its email has in the old account, where that was another one’s', async () => {
  await writes(row());
  await both(async (ledger) => ledger.recordSourceRef(TENANT, MAPPING, 'email', KEY, null));
  expect(await of()).toMatchObject({ sourceRef: undefined, sentAt: 100, targetId: '41' });
  expect(await both(async (ledger) => ledger.findBySourceRef(TENANT, MAPPING, 'email', 'INBOX:3'))).toBeUndefined();
});

it('the row of an email that nobody can tell from the others ends, with what was said of it, and the check does not miss its copy', async () => {
  const other = letterKeyHash(SCAN, 200);
  for (const one of [row(), row({ naturalKeyHash: other, sentAt: 200, targetId: '42' }), row({ naturalKeyHash: PLACE, placeOf: KEY, collection: 'Scans', targetId: '43' })]) {
    await both(async (ledger) => void (await ledger.recordIfAbsent(one)));
  }
  for (const key of [KEY, PLACE]) await both(async (ledger) => void (await ledger.recordReportedDeletion(TENANT, MAPPING, 'email', key)));
  await both(async (ledger) => void (await ledger.applyDeletion(TENANT, MAPPING, 'email', PLACE)));
  for (const key of [KEY, PLACE]) await both((ledger) => ledger.endRowOfNobody(TENANT, MAPPING, key));
  const is = async (key: string) =>
    both(async (ledger) => {
      const { status, deletionReportedAt, targetId, sourceRef } = (await ledger.find(TENANT, MAPPING, 'email', key))!;
      return [status, deletionReportedAt, targetId, sourceRef];
    });
  expect(await is(KEY)).toEqual(['superseded', undefined, '41', undefined]);
  expect(await both(async (ledger) => (await ledger.find(TENANT, MAPPING, 'email', PLACE))!.status), 'and one that was removed on its owner’s word stays so').toBe('tombstoned');
  const counted = await withTenant(driver, TENANT, (db) => createLedgerVerificationReader({ db }).getAllNaturalKeyHashes(TENANT, MAPPING, 'email'));
  expect([counted, await verificationReaderOf(memory).getAllNaturalKeyHashes(TENANT, MAPPING, 'email')]).toEqual([[other], [other]]);
});

it('the check hears of each email whose Message-ID another one has, and of no other', async () => {
  await writes(
    row(),
    // Made from what the new account has, where the id stands in its brackets.
    row({ naturalKeyHash: OWN, naturalKey: '<scan@printer.example>', targetId: '42', sentAt: 200, status: 'adopted' }),
    row({ naturalKeyHash: placeKeyHash(OWN, 'Scans'), naturalKey: 'scan@printer.example', placeOf: OWN, collection: 'Scans', targetId: '43', sentAt: 200 }),
    row({ naturalKeyHash: letterKeyHash(SCAN, 300), naturalKey: 'scan@printer.example', targetId: '', targetCollection: undefined, sentAt: undefined }),
    row({ naturalKeyHash: naturalKeyHash('<lunch@home.example>'), naturalKey: 'lunch@home.example' }),
    row({ itemType: 'contact', naturalKeyHash: 'a contact', naturalKey: 'lunch@home.example' }),
    // A try that gave way to another row is no second email.
    row({ naturalKeyHash: naturalKeyHash('<dinner@home.example>'), naturalKey: 'dinner@home.example' }),
    row({ naturalKeyHash: 'gave way', naturalKey: 'dinner@home.example', targetId: '', status: 'superseded' }),
  );
  await both(async (ledger) => void (await ledger.recordReportedDeletion(TENANT, MAPPING, 'email', KEY)));
  await both(async (ledger) => void (await ledger.applyDeletion(TENANT, MAPPING, 'email', KEY)));
  const inOrder = <T extends { readonly naturalKeyHash: string }>(all: ReadonlyArray<T>): T[] => [...all].sort((a, b) => (a.naturalKeyHash < b.naturalKeyHash ? -1 : 1));
  const real = inOrder(await withTenant(driver, TENANT, (db) => createLedgerVerificationReader({ db }).emailsUnderOneId(TENANT, MAPPING)));
  expect(real).toEqual(
    inOrder([
      { messageId: 'scan@printer.example', naturalKeyHash: KEY, targetId: '41', targetCollection: 'INBOX', sentAt: 100 },
      { messageId: 'scan@printer.example', naturalKeyHash: OWN, targetId: '42', targetCollection: 'INBOX', sentAt: 200 },
      { messageId: 'scan@printer.example', naturalKeyHash: letterKeyHash(SCAN, 300), targetId: '' },
    ]),
  );
  expect(inOrder(await verificationReaderOf(memory).emailsUnderOneId!(TENANT, MAPPING))).toEqual(real);
});
