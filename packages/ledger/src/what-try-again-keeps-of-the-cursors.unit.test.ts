// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT *TRY AGAIN* KEEPS OF THE CURSORS, on real tables (0092 T45, 2027-01-01).
 *
 * The button has every collection read from its beginning by the next pass, for what could not be copied waits there. It used to
 * drop every cursor for that. Outlook, Google Calendar and a Nextcloud name what left a collection since a cursor, and once. So
 * what somebody threw away after the last pass, and before they pressed, was never asked about.
 *
 * And which emails share a Message-ID stays where it is (0092 T17). Without it a scan that was alone in its folder by then was taken
 * for the first one that had been copied, and its own copy looked like one whose email had gone. So does which files in the bin are
 * earlier ones of their name (0058 T27).
 */
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import {
  asMappingId, asTenantId, beforeItStartedOverKey, discardedScanCursorKey, isACollectionsCursor, EARLIER_IN_THE_BIN_KEY, keywordCursorKey, MESSAGE_IDS_OF_SEVERAL_KEY, oldMovesAskedKey, ownCursorKey, sharedPlaceKey, sinceTheSwitchKey, windowCursorKey, windowRecordKey,
} from '@openmig/shared';
import { MemoryCursorStore } from '../../core/src/__testing__/memory.ts';
import { PgCursorStore, pgliteDriver, runMigrations, withTenant, type LedgerDriver } from './index.ts';

const P = '00920045-e29b-41d4-a716-4466554400';
const TENANT = asTenantId(`${P}01`);
const [MINE, OTHER] = [asMappingId(`${P}31`), asMappingId(`${P}32`)];
let driver: LedgerDriver;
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
  await sql('INSERT INTO tenant (id, name) VALUES ($1, $2)', [TENANT, 'try again']);
  await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','o365','m','{}'::jsonb,'connected')`, [`${P}11`, TENANT]);
  await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1,$2,$3,'user')`, [`${P}21`, TENANT, `${P}11`]);
  for (const id of [MINE, OTHER]) await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [id, TENANT, `${P}21`]);
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});
beforeEach(async () => void (await sql('DELETE FROM cursor WHERE tenant_id = $1', [TENANT])));

/** How far four collections were read, each data type in its own place, and one of a migration of the last ninety days. */
const OWN = ['Inbox', ownCursorKey('calendar', '/calendars/team/'), ownCursorKey('task', '/calendars/team/'), ownCursorKey('file', 'Documents'), windowCursorKey('Sent')];
/** And the other things that stand there. */
const REST = [keywordCursorKey('Inbox'), discardedScanCursorKey('Trash'), oldMovesAskedKey('email'), sinceTheSwitchKey('email'), sharedPlaceKey('contact', '/books/one/'), windowRecordKey('email')];
/** What is no place that was reached. */
const STAYS = [MESSAGE_IDS_OF_SEVERAL_KEY, EARLIER_IN_THE_BIN_KEY];

it('each collection starts over, and how far it was read stands beside it; the rest is dropped, and another migration keeps all of its own', async () => {
  const memory = new MemoryCursorStore();
  /** On the real tables, and on the double that the passes are tested with. */
  const both = async (work: (cursors: PgCursorStore) => Promise<void>): Promise<void> => {
    await withTenant(driver, TENANT, (db) => work(new PgCursorStore(db)));
    await work(memory as unknown as PgCursorStore);
  };
  const keys = async (mapping: typeof MINE) => {
    const real = (await sql('SELECT folder_path, cursor_value FROM cursor WHERE mapping_id = $1', [mapping])).map((row) => [row.folder_path, row.cursor_value] as [string, string]);
    for (const [key, value] of real) expect(await memory.get(TENANT, mapping, key)).toEqual({ value });
    return Object.fromEntries(real);
  };
  expect([...OWN, ...REST, ...STAYS].filter(isACollectionsCursor)).toEqual(OWN);
  await both(async (cursors) => {
    for (const mapping of [MINE, OTHER]) for (const key of [...OWN, ...REST, ...STAYS]) await cursors.set(TENANT, mapping, key, { value: `${key} until nine` });
    // Started over once before, and not read since.
    await cursors.set(TENANT, MINE, beforeItStartedOverKey('Inbox'), { value: 'Inbox until eight' });
    await cursors.startOver(TENANT, MINE);
  });
  const now = Object.fromEntries([
    ...OWN.map((key) => [beforeItStartedOverKey(key), key === 'Inbox' ? 'Inbox until eight' : `${key} until nine`]),
    ...STAYS.map((key) => [key, `${key} until nine`]),
  ]);
  expect(await keys(MINE)).toEqual(now);
  expect(Object.keys(await keys(OTHER)).sort()).toEqual([...OWN, ...REST, ...STAYS].sort());
  // Pressed again: nothing was read since.
  await both((cursors) => cursors.startOver(TENANT, MINE));
  expect(await keys(MINE)).toEqual(now);
});
