// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DRAFT AGAIN, AND ITS MAPPING FILE (workplan 0190 T10), on the real appliance over PGlite.
 *
 * After a migration started over its page says that its mapping file may be changed. Whoever then named another new account in that file had an
 * appliance that did not start, and every migration on it stood still. What the migration is may not change while it has
 * copies (workplan 0125 T2), and the appliance compared the file with the last one, and not with what is left.
 *
 *  1. While its page says that it is a draft again, its file may say anything. Once it has copied with that, it may not.
 *  2. What the books still keep is about the accounts that the file named then, and goes: how far a kind was read of which nothing was copied, and
 *     the question about empty folders. Ticked after the change, a folder of the same name would have gone from the other account.
 *  3. While it starts over, and where copies are left, the appliance refuses the file as ever. And it says no more that what was copied stays
 *     where it is, for some of it went, or is about to go.
 *  4. Somebody can stop it while the last of it goes, the empty folders that they ticked. Its copies are gone by then, so its file may change all the
 *     same. Until 2027-01-02 that appliance did not start either.
 *
 * PGlite has one connection, so what a pass would write is written while the appliance is stopped.
 */

import { afterAll, describe, expect, it, vi } from 'vitest';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver, startOverOf, withTenant } from '@openmig/ledger';
import { noteStartOverRemoved, START_OVER_ORDERED_KEY, type StartOverOrdered, type StartOverResponse } from '@openmig/shared';
import { mappingSeed, uuidFromString } from './config-dir.ts';
import { start } from './index.ts';

const tempDirs: string[] = [];
const tempDir = (prefix: string): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
};
afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

// UUID family 0190fa00-…, unused elsewhere in the repo.
const TENANT = '0190fa00-e29b-41d4-a716-446655440001';
const MAPPING = '0190fa00-e29b-41d4-a716-446655440002';
const ROW = uuidFromString(mappingSeed(TENANT, MAPPING));
const AT = '2027-01-02T10:00:00.000Z';
const CONFIRMED = '2027-01-02T10:10:00.000Z';
const ENDED = '2027-01-02T10:20:00.000Z';

const [configDir, dataDir] = [tempDir('ownpace-another-file-cfg-'), tempDir('ownpace-another-file-db-')];
const boot = (pgliteDataDir = dataDir) => start({ persistence: 'pglite', pgliteDataDir, configDir, port: 0, host: 'localhost' });
/** The mapping file, into the account of this user at the new provider. */
const theFileNames = (user: string): void =>
  writeFileSync(
    join(configDir, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: { type: 'imap-oauth2', host: 'localhost', port: 1, user: 'old@invalid', auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' } },
      target: { type: 'jmap', baseUrl: 'http://localhost:1', user, auth: { kind: 'basic', passwordFromEnv: 'OPENMIG_TEST_NOPE' } },
    }),
  );
/** Started with that file, what its page reads. */
async function startedWith(user: string): Promise<StartOverResponse> {
  theFileNames(user);
  const handle = await boot();
  try {
    return (await (await fetch(`http://localhost:${handle.port}/mappings/${MAPPING}/start-over`)).json()) as StartOverResponse;
  } finally {
    await handle.stop();
  }
}
/** Or why it did not start. On a copy of the books: a process that opened them keeps their lock, and the real one is over by then. */
async function refusedWith(user: string): Promise<string> {
  theFileNames(user);
  const copy = tempDir('ownpace-another-file-db-');
  cpSync(dataDir, copy, { recursive: true });
  return boot(copy).then(
    async (handle) => (await handle.stop(), 'it started'),
    (err: unknown) => (err as Error).message,
  );
}
async function inTheBooks<T>(fn: (driver: ReturnType<typeof pgliteDriver>) => Promise<T>): Promise<T> {
  const driver = pgliteDriver({ dataDir });
  try {
    return await fn(driver);
  } finally {
    await driver.end();
  }
}
const sql = (text: string, params: unknown[] = []) =>
  inTheBooks(async (driver) => {
    const conn = await driver.acquire();
    try {
      return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
    } finally {
      conn.release();
    }
  });
const itsNewAccount = async () =>
  (await sql('SELECT b.external_id FROM mailbox_mapping m JOIN mailbox b ON b.id = m.target_mailbox_id WHERE m.id = $1', [ROW]))[0]?.external_id;
/** An order as the doors keep it, and, where it came to its end, what a pass wrote then. */
const anOrder = (order: Partial<StartOverOrdered>, ended: boolean) =>
  inTheBooks((driver) =>
    withTenant(driver, TENANT, async (db) => {
      const of = startOverOf(db, TENANT, ROW);
      await of.cursors.set(of.tenantId, of.mappingId, START_OVER_ORDERED_KEY, { value: JSON.stringify({ at: AT, kinds: ['email'], ...order }) });
      if (ended) {
        await noteStartOverRemoved(of, {
          of: CONFIRMED, endedAt: ENDED, kinds: { email: { goes: 1, alreadyGone: 0, stays: {} } }, places: { removed: 0, asked: [{ domain: 'email', id: 'mb-7', name: 'Work' }] },
        });
      }
    }),
  );
const confirmed = { at: CONFIRMED, countedAt: CONFIRMED, goes: 1 };

describe('the mapping file of a migration that started over', () => {
  it('may name another new account once it is a draft again, and not any more once it has copied to that one', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await startedWith('first@invalid');
    await anOrder({ confirmed }, true);
    // Its calendar was read and had nothing in it, so nothing of that kind was copied, and nothing went.
    await sql(`INSERT INTO cursor (id, tenant_id, mapping_id, folder_path, cursor_value) VALUES (gen_random_uuid(), $1, $2, '/cal/work/', 'sync-41')`, [TENANT, ROW]);
    await sql(`INSERT INTO place_made (tenant_id, mapping_id, domain, target_id, name, depth) VALUES ($1, $2, 'calendar', 'c-1', 'Work', 0)`, [TENANT, ROW]);
    const kept = () => sql(`SELECT folder_path FROM cursor WHERE mapping_id = $1 AND folder_path = '/cal/work/' UNION ALL SELECT target_id FROM place_made WHERE mapping_id = $1`, [ROW]);
    // The same file: a draft again, with a question about a folder of this account.
    expect(await startedWith('first@invalid')).toMatchObject({ isADraft: true, startOver: { state: 'ended', places: [{ id: 'mb-7' }] } });
    expect([await itsNewAccount(), (await kept()).length]).toEqual(['first@invalid', 2]);

    const other = await startedWith('second@invalid');
    expect(other).toMatchObject({ isADraft: true, startOver: { state: 'ended', removed: { goes: 1 } } });
    expect(other.startOver).not.toHaveProperty('places');
    expect([await itsNewAccount(), await kept()]).toEqual(['second@invalid', []]);
    // And nobody has to get it right at once.
    expect(await startedWith('third@invalid')).toMatchObject({ isADraft: true });

    await sql(`INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status) VALUES ($1,$2,'email','INBOX','<a@invalid>',$3,'copied')`, [TENANT, ROW, '1'.padStart(64, '0')]);
    const refused = await refusedWith('fourth@invalid');
    expect(refused).toContain('target.account: third@invalid -> fourth@invalid');
    expect(refused).toContain('choose Start over on its page');
    expect(refused).toContain('Nothing in the new account is moved or removed by either.');
    expect(await startedWith('third@invalid')).toMatchObject({ offered: { ok: true, kinds: ['email'] } });
  }, 120_000);

  it('may not change what it is while it starts over, and nothing there says that what was copied stays', async () => {
    await sql(`UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [ROW]);
    // Counted, and waiting for its owner: put back, the file lets the order stand.
    await anOrder({ at: ENDED }, false);
    const refused = await refusedWith('fourth@invalid');
    expect(refused).toContain('target.account: third@invalid -> fourth@invalid');
    expect(refused).toMatch(/while it is starting over\./);
    expect(refused).toMatch(/It then goes on starting over, and once its page says that it is back at the beginning, its file may say anything\.$/);
    expect(refused).not.toMatch(/stays (exactly )?where it is|is moved or removed/);
    expect(await startedWith('third@invalid')).toMatchObject({ startOver: { state: 'counting' } });
  }, 120_000);

  it('may name another one where somebody stopped it while only its empty folders went', async () => {
    const copied = await sql(`DELETE FROM item WHERE mapping_id = $1 RETURNING domain, collection, natural_key, natural_key_hash`, [ROW]);
    await anOrder({ confirmed, places: { at: '2027-01-02T10:25:00.000Z', which: [0] }, stoppedAt: '2027-01-02T10:30:00.000Z' }, true);
    expect(await startedWith('fourth@invalid')).toMatchObject({ isADraft: true, startOver: { state: 'ended', because: 'stopped_by_hand', removed: { goes: 1 } } });
    expect(await itsNewAccount()).toBe('fourth@invalid');
    // As it was, for what comes after this.
    await startedWith('third@invalid');
    const { domain, collection, natural_key: key, natural_key_hash: hash } = copied[0]!;
    await sql(`INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status) VALUES ($1,$2,$3,$4,$5,$6,'copied')`, [TENANT, ROW, domain, collection, key, hash]);
  }, 120_000);

  it('may not either once it was stopped halfway, for copies are left', async () => {
    await anOrder({ at: ENDED, stoppedAt: '2027-01-02T10:30:00.000Z' }, false);
    const refused = await refusedWith('fourth@invalid');
    expect(refused).toContain('target.account: third@invalid -> fourth@invalid');
    expect(refused).not.toMatch(/stays exactly where it is/);
  }, 120_000);
});
