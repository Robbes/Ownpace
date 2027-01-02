// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * STARTING OVER WITH A KIND SWITCHED OFF (workplan 0190 T10), on the real appliance over PGlite.
 *
 * Files had been copied, and then somebody switched them off in the mapping file. Their copies stay on the books, so *Start over* offered them,
 * ticked as all kinds are. But nothing opens a kind that is switched off. So the order asked ten times, a quarter of an hour apart, and ended with
 * *One of the two accounts gave no answer*. The kinds after it never had a turn.
 *
 *  1. Only what can be opened is offered, and counted without the other one in its way. The other one is named, so the page can say what to do.
 *  2. A page from before the file was changed is refused, with what to do.
 *  3. An order that has such a kind in it by now ends at once, with the reason, and removes nothing.
 *  4. Of the empty folders at the end, those of that kind are not asked about, and the others can go.
 *
 * PGlite has one connection, so the rows are written while the appliance is stopped. Nobody is at home at either account.
 */

import { afterAll, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver } from '@openmig/ledger';
import { START_OVER_COUNTED_KEY, START_OVER_ORDERED_KEY, START_OVER_REMOVED_KEY, type DiscoveryDomain, type StartOverResponse } from '@openmig/shared';
import { mappingSeed, uuidFromString } from './config-dir.ts';
import { start } from './index.ts';
import { START_OVER_KIND_SWITCHED_OFF } from './starting-over.ts';

const tempDirs: string[] = [];
const tempDir = (prefix: string): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
};
afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

// UUID family 0190ff00-…, unused elsewhere in the repo.
const TENANT = '0190ff00-e29b-41d4-a716-446655440001';
const MAPPING = '0190ff00-e29b-41d4-a716-446655440002';
const ROW = uuidFromString(mappingSeed(TENANT, MAPPING));
const AT = '2027-01-02T10:00:00.000Z';
const COUNTED = '2027-01-02T10:05:00.000Z';

const [configDir, dataDir] = [tempDir('ownpace-switched-off-cfg-'), tempDir('ownpace-switched-off-db-')];
/** The appliance with this kind of its two switched on, or both, and what its door says. */
async function theApplianceWith<T>(on: 'calendar' | 'both', fn: (ask: (step?: string, body?: object) => Promise<{ status: number; body: StartOverResponse }>) => Promise<T>): Promise<T> {
  const dav = { type: 'webdav', url: 'http://localhost:1/dav/', user: 'nobody@invalid', auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' } };
  const caldav = { ...dav, type: 'caldav' };
  writeFileSync(
    join(configDir, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: dav,
      target: dav,
      domains: { files: { enabled: on === 'both', source: dav, target: dav }, calendar: { enabled: true, source: caldav, target: caldav } },
    }),
  );
  const handle = await start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir, port: 0, host: 'localhost' });
  try {
    return await fn(async (step = '', body) => {
      const res = await fetch(`http://localhost:${handle.port}/mappings/${MAPPING}/start-over${step}`, {
        method: body === undefined ? 'GET' : 'POST',
        ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      });
      return { status: res.status, body: (await res.json()) as StartOverResponse };
    });
  } finally {
    await handle.stop();
  }
}
async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const driver = pgliteDriver({ dataDir });
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    conn.release();
    await driver.end();
  }
}
const aCopy = (domain: DiscoveryDomain, n: number) =>
  sql(`INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status) VALUES ($1, $2, $3, 'Work', $4, $5, 'copied')`, [TENANT, ROW, domain, `Work/${n}`, String(n).padStart(64, '0')]);
const keep = (key: string, what: object) =>
  sql(
    `INSERT INTO cursor (id, tenant_id, mapping_id, folder_path, cursor_value) VALUES (gen_random_uuid(), $1, $2, $3, $4)
       ON CONFLICT (tenant_id, mapping_id, folder_path) DO UPDATE SET cursor_value = excluded.cursor_value`,
    [TENANT, ROW, key, JSON.stringify(what)],
  );

describe('a kind that the mapping file has switched off, and of which there are copies', () => {
  it('is named and not offered, and does not hold up the others', async () => {
    await theApplianceWith('both', async () => undefined);
    await aCopy('file', 1);
    await aCopy('calendar', 2);
    expect(await theApplianceWith('both', async (ask) => (await ask()).body)).toEqual({ offered: { ok: true, kinds: ['calendar', 'file'] } });

    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await theApplianceWith('calendar', async (ask) => {
      expect((await ask()).body).toEqual({ offered: { ok: true, kinds: ['calendar'] }, switchedOff: ['file'] });
      // As an open page still has it, from before the file was changed.
      expect(await ask('', { kinds: ['calendar', 'file'] })).toEqual({ status: 409, body: START_OVER_KIND_SWITCHED_OFF });
      expect(await ask('', { kinds: ['calendar'] })).toMatchObject({ status: 202, body: { startOver: { state: 'counting', kinds: ['calendar'] }, switchedOff: ['file'] } });
      await vi.waitFor(() => expect(said.mock.calls.flat().join(' ')).toMatch(/\[start-over\] calendar: no answer/), 10_000);
      expect(said.mock.calls.flat().join(' ')).not.toMatch(/not enabled in config/);
      expect((await ask('/stop', {})).status).toBe(200);
    });
    said.mockRestore();
  }, 120_000);

  it('ends an order that has it, which was counted while it was on, and nothing went', async () => {
    await keep(START_OVER_ORDERED_KEY, { at: AT, kinds: ['calendar', 'file'] });
    await keep(START_OVER_COUNTED_KEY, { of: AT, kinds: { calendar: { goes: 1, alreadyGone: 0, stays: {} }, file: { goes: 1, alreadyGone: 0, stays: {} } }, endedAt: COUNTED });
    expect(await theApplianceWith('both', async (ask) => (await ask()).body.startOver?.state), 'it waits for its owner').toBe('counted');
    await theApplianceWith('calendar', async (ask) => {
      await vi.waitFor(async () => expect((await ask()).body.startOver).toMatchObject({ state: 'ended', because: 'switched_off' }), 10_000);
      expect((await ask()).body.startOver).not.toHaveProperty('removed');
    });
    expect(await sql('SELECT domain FROM item WHERE mapping_id = $1 ORDER BY domain', [ROW])).toEqual([{ domain: 'calendar' }, { domain: 'file' }]);
  }, 120_000);

  it('is not asked about at the end either', async () => {
    await sql('DELETE FROM item WHERE mapping_id = $1', [ROW]);
    await keep(START_OVER_ORDERED_KEY, { at: AT, kinds: ['calendar', 'file'], confirmed: { at: COUNTED, countedAt: COUNTED, goes: 2 } });
    const asked = [{ domain: 'calendar', id: '/cal/work/', name: 'Work' }, { domain: 'file', id: 'Work', name: 'Work' }];
    await keep(START_OVER_REMOVED_KEY, { of: COUNTED, kinds: {}, places: { removed: 0, asked }, endedAt: COUNTED });
    await theApplianceWith('calendar', async (ask) => {
      // How many of the other kind are left is told: nobody asks about those, and the question comes once.
      expect((await ask()).body).toMatchObject({ isADraft: true, startOver: { state: 'ended', places: [asked[0]], morePlaces: { file: 1 } } });
      expect(await ask('/places', { which: asked })).toEqual({ status: 409, body: START_OVER_KIND_SWITCHED_OFF });
      const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      expect(await ask('/places', { which: [asked[0]] })).toMatchObject({ status: 202, body: { startOver: { state: 'removing', placesGoing: 1 } } });
      // And the files that are off do not end it for the calendar, which is asked. (Nobody is at home there, so it is asked again later.)
      await vi.waitFor(() => expect(said.mock.calls.flat().join(' ')).toMatch(/\[start-over\] calendar: no answer/), 10_000);
      said.mockRestore();
      expect((await ask()).body.startOver).toMatchObject({ state: 'removing', placesGoing: 1 });
    });
  }, 120_000);
});
