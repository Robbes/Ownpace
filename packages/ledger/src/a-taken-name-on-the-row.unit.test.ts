// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A FILE WHOSE NAME ANOTHER FILE HAS IN THE NEW ACCOUNT, AS ITS ROW SAYS IT (0058 T23; the owner, 2027-01-01).
 *
 * Its row is `adopted`, as that of any item that was found there, and says beside the id of what stands there that it is
 * another one. What the rest of the product makes of a row has to follow from that:
 *
 *  1. it is not copied, by name, and a pass can ask for those names;
 *  2. nobody expects it in the new account, and what stands there under that name is no copy of ours;
 *  3. written again without that word, it has lost it, for it went with the id it was about;
 *  4. once the old account has it no more under that name, it is missed no more;
 *  5. and a try that fails keeps nothing of theirs. With the id of what stands there on it, the next try was a rewrite, and a
 *     rewrite goes over what it finds.
 *
 * PGlite as `app_user`, and the in-memory ledger beside it, which other tests take for it: the two give one answer. UUID
 * family 00580231-…, unused elsewhere.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DELETION_CONFIRMATIONS, asMappingId, asTenantId, fileNaturalKeyHash, type LedgerRecord } from '@openmig/shared';
import { verificationReaderOf, MemoryLedger } from '../../core/src/__testing__/memory.ts';
import { createLedgerVerificationReader, pgliteDriver, PgLedger, runMigrations, withTenant, type LedgerDriver } from './index.ts';

const P = '00580231-e29b-41d4-a716-4466554423';
const TENANT = asTenantId(`${P}01`);
const MAPPING = asMappingId(`${P}02`);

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
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'a taken name']);
  await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','webdav','d','{}'::jsonb,'connected')`, [`${P}11`, TENANT]);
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
const row = (path: string, more: Partial<LedgerRecord> = {}): LedgerRecord => ({
  tenantId: TENANT, mappingId: MAPPING, itemType: 'file', naturalKeyHash: fileNaturalKeyHash(path), naturalKey: path, collection: path.split('/').slice(0, -1).join('/') || '/',
  contentHash: 'aa', targetId: path, createdAt: '2027-01-01T00:00:00Z', sizeBytes: 10, sourceVersion: 'v1', status: 'adopted', ...more,
});
const put = (path: string, more: Partial<LedgerRecord> = {}) => both(async (ledger) => void (await ledger.recordIfAbsent(row(path, more))));
const find = (path: string) =>
  both(async (ledger) => {
    const { status, targetId, nameTaken, contentHash, sizeBytes, sourceVersion, targetVersion } = (await ledger.find(TENANT, MAPPING, 'file', fileNaturalKeyHash(path)))!;
    return { status, targetId, nameTaken: nameTaken ?? null, contentHash, sizeBytes: Number(sizeBytes), sourceVersion, targetVersion: targetVersion ?? null };
  });
/** The names that a pass asks about: those that are missed, and as many as this of those that nobody looked at. */
const asked = (most = 0) =>
  both(async (ledger) => (await ledger.namesToAskAbout(TENANT, MAPPING, 'file', most)).map(({ naturalKey, collection, nameTaken }) => `${collection}: ${naturalKey}, ${nameTaken ?? 'not looked at'}`).sort());
/** What a writer calls the file that stands there. */
const THEIRS = '31 bytes, 2025-02-01T12:00:00.000Z';

describe('a file whose name is taken, on its row', () => {
  it('is not copied, by name, and a pass can ask for those names (1)', async () => {
    await put('Documents/cv.pdf', { nameTaken: THEIRS });
    await put('Documents/a letter.odt', { nameTaken: THEIRS });
    await put('yours.txt', { nameTaken: false });
    await put('from before.txt');
    await put('from before too.txt');
    await put('ours, and edited there.txt', { targetVersion: 'v1' });
    // From before names were written down: nobody can ask about it, and it takes nobody's turn.
    await put('a row without its name.txt', { naturalKey: '' });
    await put('ours.txt', { status: 'copied' });
    const missed = [`Documents: Documents/a letter.odt, ${THEIRS}`, `Documents: Documents/cv.pdf, ${THEIRS}`];
    expect(await asked()).toEqual(missed);
    expect(await asked(10)).toEqual(['/: from before too.txt, not looked at', '/: from before.txt, not looked at', ...missed]);
    expect(await asked(1)).toHaveLength(3);
    // One that was looked at, and is the same file, is told from one that nobody looked at.
    expect(await Promise.all(['yours.txt', 'from before.txt'].map(async (path) => (await find(path)).nameTaken))).toEqual([false, null]);
    const named = (statuses: Parameters<PgLedger['listNotCopied']>[2]['statuses'], perReason = 10) =>
      both(async (ledger) => (await ledger.listNotCopied(TENANT, MAPPING, { statuses, perReason })).map(({ category, count, items }) => [category, count, items.map(({ displayName }) => displayName)]));
    expect(await named(['left_behind', 'name_taken'])).toEqual([['name_taken', 2, ['a letter.odt', 'cv.pdf']]]);
    expect(await named(['name_taken'], 1)).toEqual([['name_taken', 2, ['a letter.odt']]]);
    expect(await named(['left_behind', 'failed'])).toEqual([]);
  });

  it('has its turn: the folders after the one where a pass stopped come first', async () => {
    for (const folder of ['A', 'B', 'C']) {
      await put(`${folder}/cv.pdf`, { nameTaken: THEIRS });
      await put(`${folder}/from before.txt`);
    }
    const inTurn = (most: number, after?: string) =>
      both(async (ledger) => (await ledger.namesToAskAbout(TENANT, MAPPING, 'file', most, after)).map(({ naturalKey }) => naturalKey));
    // One list, folder by folder. Were the taken ones all of them first, then three closed folders would keep the rest waiting.
    const of = (...letters: string[]) => letters.flatMap((f) => [`${f}/cv.pdf`, `${f}/from before.txt`]);
    expect(await inTurn(10)).toEqual(of('A', 'B', 'C'));
    expect(await inTurn(10, 'A')).toEqual(of('B', 'C', 'A'));
    // Of those that nobody looked at so many, and no more.
    expect(await inTurn(1, 'C')).toEqual([...of('A'), 'B/cv.pdf', 'C/cv.pdf']);
    expect(await inTurn(1, 'B')).toEqual([...of('C'), 'A/cv.pdf', 'B/cv.pdf']);
  });

  it('is expected by nobody, and what stands there is no copy of ours (2)', async () => {
    await put('cv.pdf', { nameTaken: THEIRS });
    await put('yours.txt');
    expect(await both(async (ledger) => (await ledger.whereCopiesStand(TENANT, MAPPING, 'file')).map(({ targetId }) => targetId))).toEqual(['yours.txt']);
    const check = async (reader: ReturnType<typeof createLedgerVerificationReader>) => ({
      count: await reader.countItems(TENANT, MAPPING, 'file'),
      bytes: await reader.totalSizeBytes(TENANT, MAPPING, 'file'),
      taken: await reader.countNamesTaken(TENANT, MAPPING, 'file'),
      keys: await reader.getAllNaturalKeyHashes(TENANT, MAPPING, 'file'),
      sampled: (await reader.getSamples(TENANT, MAPPING, 'file', 10)).length,
    });
    const real = await withTenant(driver, TENANT, (db) => check(createLedgerVerificationReader({ db })));
    expect(real).toEqual({ count: 1, bytes: 10, taken: 1, keys: [fileNaturalKeyHash('yours.txt')], sampled: 1 });
    expect(await check(verificationReaderOf(memory) as never)).toEqual(real);
  });

  it('loses that word with the id it was about (3)', async () => {
    await put('cv.pdf', { nameTaken: THEIRS });
    expect(await find('cv.pdf')).toMatchObject({ status: 'adopted', nameTaken: THEIRS });
    await both(async (ledger) => void (await ledger.recordUpdate(row('cv.pdf', { status: 'copied', targetVersion: 'v9' }))));
    expect(await find('cv.pdf')).toMatchObject({ status: 'copied', nameTaken: null, targetVersion: 'v9' });
    expect(await asked(10)).toEqual([]);
  });

  it('has not the version of a copy of ours that was under that name before (3)', async () => {
    await put('cv.pdf', { status: 'tombstoned', targetVersion: 'v1' });
    await both(async (ledger) => void (await ledger.recordUpdate(row('cv.pdf', { nameTaken: THEIRS }))));
    expect(await find('cv.pdf')).toMatchObject({ status: 'adopted', nameTaken: THEIRS, targetVersion: null });
    expect(await asked()).toEqual([`/: cv.pdf, ${THEIRS}`]);
    // While one that is written again without a word of its version keeps it.
    await put('notes.txt', { status: 'copied', targetVersion: 'v1' });
    await both(async (ledger) => void (await ledger.recordUpdate(row('notes.txt', { status: 'updated' }))));
    expect(await find('notes.txt')).toMatchObject({ targetVersion: 'v1' });
  });

  it.each(['deletion_reported_at', 'deletion_trashed_at'])('is missed no more once the old account threw it away: %s (4)', async (column) => {
    await put('cv.pdf', { nameTaken: THEIRS });
    await sql(`UPDATE item SET ${column} = now() WHERE tenant_id = $1`, [TENANT]);
    const said = await withTenant(driver, TENANT, async (db) => [
      await new PgLedger(db).namesToAskAbout(TENANT, MAPPING, 'file', 10),
      await createLedgerVerificationReader({ db }).countNamesTaken(TENANT, MAPPING, 'file'),
      await createLedgerVerificationReader({ db }).countItems(TENANT, MAPPING, 'file'),
    ]);
    expect(said).toEqual([[], 0, 0]);
  });

  it('is missed no more where as many passes did not see it as it takes to call it gone, or where a pass says that the old account has it no more (6)', async () => {
    await put('cv.pdf', { nameTaken: THEIRS });
    await put('plan.odt', { nameTaken: THEIRS });
    await sql(`UPDATE item SET absent_passes = ${DELETION_CONFIRMATIONS - 1} WHERE tenant_id = $1 AND natural_key = 'cv.pdf'`, [TENANT]);
    const missed = () => withTenant(driver, TENANT, (db) => createLedgerVerificationReader({ db }).countNamesTaken(TENANT, MAPPING, 'file'));
    expect(await missed()).toBe(2);
    await sql(`UPDATE item SET absent_passes = ${DELETION_CONFIRMATIONS} WHERE tenant_id = $1 AND natural_key = 'cv.pdf'`, [TENANT]);
    expect(await missed()).toBe(1);
    await both((ledger) => ledger.recordNameTaken(TENANT, MAPPING, 'file', fileNaturalKeyHash('plan.odt'), ''));
    expect(await missed()).toBe(0);
    // And it is still no copy of ours, nor one that is expected there.
    expect(await find('plan.odt')).toMatchObject({ status: 'adopted', nameTaken: '', targetId: 'plan.odt' });
    expect(await both(async (ledger) => (await ledger.whereCopiesStand(TENANT, MAPPING, 'file')).length)).toBe(0);
  });

  it('is written down of what was found there alone, beside all that the row says of it (7)', async () => {
    await put('from before.txt', { targetCollection: 'box 1' });
    await put('ours.txt', { status: 'copied' });
    for (const path of ['from before.txt', 'ours.txt']) await both((ledger) => ledger.recordNameTaken(TENANT, MAPPING, 'file', fileNaturalKeyHash(path), THEIRS));
    expect((await find('from before.txt')).nameTaken).toBe(THEIRS);
    expect((await find('ours.txt')).nameTaken).toBeNull();
    expect((await sql(`SELECT target_ref FROM item WHERE natural_key = 'from before.txt'`))[0]).toEqual({ target_ref: { id: 'from before.txt', in: 'box 1', taken: THEIRS } });
    await both((ledger) => ledger.recordNameTaken(TENANT, MAPPING, 'file', fileNaturalKeyHash('from before.txt'), false));
    expect(await asked(10)).toEqual([]);
  });

  /** `false` says that the very file is there, and a press shares it. That was written of nothing at all too (0055 T6). */
  it('is asked about no more once nothing has the name there, and is no file of theirs for it (8)', async () => {
    await put('from before.txt');
    await both((ledger) => ledger.recordNameTaken(TENANT, MAPPING, 'file', fileNaturalKeyHash('from before.txt'), null));
    expect((await sql(`SELECT target_ref FROM item WHERE natural_key = 'from before.txt'`))[0]).toEqual({ target_ref: { id: 'from before.txt', taken: null } });
    expect(await find('from before.txt')).toMatchObject({ status: 'adopted', nameTaken: null });
    expect(await asked(10)).toEqual([]);
  });

  it('keeps nothing of theirs through a try that fails, where a copy of ours keeps all (5)', async () => {
    await put('cv.pdf', { nameTaken: THEIRS, targetVersion: 'theirs' });
    await put('yours.txt');
    await put('ours.txt', { status: 'copied', targetVersion: 'v9' });
    const next = { contentHash: 'bb', sizeBytes: 20, sourceVersion: 'v2', targetId: '', status: 'failed' as const };
    for (const path of ['cv.pdf', 'yours.txt', 'ours.txt']) await both(async (ledger) => void (await ledger.recordFailure(row(path, next), 'PUT failed with status 503')));
    const ofThisTry = { status: 'failed', targetId: '', nameTaken: null, contentHash: 'bb', sizeBytes: 20, sourceVersion: 'v2', targetVersion: null };
    expect([await find('cv.pdf'), await find('yours.txt')]).toEqual([ofThisTry, ofThisTry]);
    expect(await find('ours.txt')).toEqual({ status: 'failed', targetId: 'ours.txt', nameTaken: null, contentHash: 'aa', sizeBytes: 10, sourceVersion: 'v1', targetVersion: 'v9' });
    // And the next try that fails is of that first one.
    await both(async (ledger) => void (await ledger.recordFailure(row('cv.pdf', { ...next, contentHash: 'cc' }), 'PUT failed with status 503')));
    expect(await find('cv.pdf')).toEqual(ofThisTry);
  });
});
