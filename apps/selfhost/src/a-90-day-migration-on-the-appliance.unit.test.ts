// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION OF ONLY THE LAST 90 DAYS, ON THE APPLIANCE (workplan 0170 D8,
 * §5.3 and §5.4; 2026-12-23), on the real appliance on PGlite.
 *
 * Its End, Keep copying and Finish refuse it, as managed's doors do: it is
 * not switched over before it copies everything. On this edition that is the
 * key `recentOnly` taken out of the mapping file, and the refusals say so, in
 * both languages. The boot that finds it gone opens the first copy of mail,
 * files and calendars again, so nothing calls the migration kept in step while
 * its older items are still coming, and forgets what was counted of the 90
 * days. Until then its report says 90 days, never complete, and the status its
 * pages read says that it is one. A finished one stays what it was finished
 * as: nothing older would come.
 *
 * The connectors point at port 1 and the schedule never fires: what is under
 * test is the doors and the boot, not a pass.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver } from '@openmig/ledger';
import {
  ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED,
  ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_SWITCHED_OVER,
} from '@openmig/shared';
import { start, type SelfhostHandle } from './index.ts';
import { mappingSeed, uuidFromString } from './config-dir.ts';

const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}
afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

// UUID family 0170d900-…, unused elsewhere in the repo.
const TENANT = '0170d900-e29b-41d4-a716-446655440001';
const MAPPING = '0170d900-e29b-41d4-a716-446655440002';
const ROW = uuidFromString(mappingSeed(TENANT, MAPPING));

const side = (type: 'caldav' | 'carddav', user: string) => ({
  type,
  url: 'http://127.0.0.1:1/remote.php/dav',
  user,
  auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
});
const dataType = (type: 'caldav' | 'carddav') => ({ enabled: true, source: side(type, 'source'), target: side(type, 'target') });

/** Calendars and contacts; only the last 90 days, or everything. */
function writeMapping(dir: string, recentOnly: boolean): void {
  writeFileSync(
    join(dir, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: side('caldav', 'source'),
      target: side('caldav', 'target'),
      domains: { calendar: dataType('caldav'), contacts: dataType('carddav') },
      ...(recentOnly ? { recentOnly: { days: 90 } } : {}),
    }),
  );
}

async function boot(cfg: string, dataDir: string): Promise<{ handle: SelfhostHandle; base: string }> {
  const handle = await start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir: cfg, port: 0, host: '127.0.0.1' });
  return { handle, base: `http://127.0.0.1:${handle.port}` };
}

async function asTheDatabase(dataDir: string, text: string, params: unknown[] = []) {
  const driver = pgliteDriver({ dataDir });
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    conn.release();
    await driver.end();
  }
}

async function post(base: string, path: string) {
  const res = await fetch(`${base}/mappings/${MAPPING}${path}`, { method: 'POST' });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const reportOf = async (base: string) =>
  ((await (await fetch(`${base}/mappings/${MAPPING}/completion-report`)).json()) as { report: { verdict: string } }).report;

const firstCopies = async (dataDir: string) =>
  (
    await asTheDatabase(
      dataDir,
      `SELECT domain, completed_at IS NOT NULL AS done FROM migration_status
        WHERE mapping_id = $1 AND domain IN ('calendar', 'contact') ORDER BY domain`,
      [ROW],
    )
  ).map((r) => `${r.domain} ${r.done ? 'copied once' : 'still copying'}`);

/** Its window is in, as a pass that reached the end of it leaves the rows, and was counted. */
const windowIn = async (dataDir: string) => {
  await asTheDatabase(
    dataDir,
    `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at)
     VALUES ($1, $2, 'calendar', 'completed', now()), ($1, $2, 'contact', 'completed', now())
     ON CONFLICT (tenant_id, mapping_id, domain) DO UPDATE SET state = 'completed', completed_at = now()`,
    [TENANT, ROW],
  );
  await asTheDatabase(
    dataDir,
    `INSERT INTO migration_discovery (tenant_id, mapping_id, domain, collections, items)
     VALUES ($1, $2, 'calendar', 1, 40), ($1, $2, 'contact', 1, 300)
     ON CONFLICT (tenant_id, mapping_id, domain) DO UPDATE SET collections = excluded.collections, items = excluded.items`,
    [TENANT, ROW],
  );
};
/** What is counted of it. A boot that could not count (port 1) keeps the count before it, and writes 0 where there was none. */
const counted = async (dataDir: string) =>
  (
    await asTheDatabase(
      dataDir,
      'SELECT domain, items FROM migration_discovery WHERE mapping_id = $1 AND items > 0 ORDER BY domain',
      [ROW],
    )
  ).map((r) => `${r.domain} ${String(r.items)}`);
/** What the pages of this edition read of it (`progressFromStatus`). */
const windowOf = async (base: string) =>
  ((await (await fetch(`${base}/status`)).json()) as { mappings: Array<{ window?: { recentOnly?: boolean } }> }).mappings[0]!
    .window?.recentOnly;

describe('a migration of only the last 90 days on the appliance', () => {
  it('is not ended, kept or finished; copying everything opens its first copy again, and then it is', async () => {
    const cfg = tempDir('ownpace-recent-cfg-');
    const dataDir = tempDir('ownpace-recent-db-');
    writeMapping(cfg, true);
    let booted = await boot(cfg, dataDir);
    try {
      expect((await post(booted.base, '/start')).status).toBe(200);
      for (const [ending, domain] of [
        ['end', 'calendar'],
        ['end', 'contact'],
        ['keep', 'calendar'],
      ] as const) {
        const refused = await post(booted.base, `/domains/${domain}/${ending}`);
        expect(refused.status).toBe(409);
        expect(refused.body).toEqual({
          error: `${ending}_refused`,
          message: ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED.en,
          messageNl: ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED.nl,
          refused: 'recent_only',
        });
      }
      // Not over it by force either.
      expect((await post(booted.base, '/domains/calendar/end?force=true')).body).toMatchObject({ refused: 'recent_only' });
      expect(await post(booted.base, '/finish?force=true')).toEqual({
        status: 409,
        body: {
          error: 'finish_refused',
          message: `${ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED.en} Nothing was changed.`,
          messageNl: ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_FINISHED.nl,
          code: 'recent_only',
        },
      });
    } finally {
      await booted.handle.stop();
    }

    await windowIn(dataDir);
    // A restart with the same file changes nothing, and its report says what it holds.
    booted = await boot(cfg, dataDir);
    try {
      expect((await reportOf(booted.base)).verdict).toBe('last_90_days_only');
      expect(await windowOf(booted.base)).toBe(true);
    } finally {
      await booted.handle.stop();
    }
    expect(await firstCopies(dataDir)).toEqual(['calendar copied once', 'contact copied once']);
    expect(await counted(dataDir)).toEqual(['calendar 40', 'contact 300']);

    // The key taken out of the file: everything, from here.
    writeMapping(cfg, false);
    booted = await boot(cfg, dataDir);
    try {
      expect((await post(booted.base, '/domains/contact/end')).body).toMatchObject({ changed: true, to: 'done' });
    } finally {
      await booted.handle.stop();
    }
    // Contacts were copied whole and keep their word; the calendars' older half is still to come.
    expect(await firstCopies(dataDir)).toEqual(['calendar still copying', 'contact copied once']);
    // The count of the 90 days went, rather than stand for everything until a new one lands.
    expect(await counted(dataDir)).toEqual(['contact 300']);
  }, 180_000);

  it('does not enter the lane, in this edition’s words, and once finished keeps what it was finished as', async () => {
    const cfg = tempDir('ownpace-recent-done-cfg-');
    const dataDir = tempDir('ownpace-recent-done-db-');
    writeMapping(cfg, true);
    let booted = await boot(cfg, dataDir);
    await booted.handle.stop();
    await windowIn(dataDir);
    const setTo = (status: string) =>
      asTheDatabase(dataDir, 'UPDATE mailbox_mapping SET status = $2 WHERE id = $1', [ROW, status]);

    await setTo('cutover');
    booted = await boot(cfg, dataDir);
    try {
      const lane = await fetch(`${booted.base}/mappings/${MAPPING}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'continuous' }),
      });
      expect(lane.status).toBe(409);
      expect(await lane.json()).toEqual({
        error: 'lifecycle_refused',
        message: `${ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_SWITCHED_OVER.en} Nothing was changed.`,
        messageNl: ON_AN_APPLIANCE_RECENT_ONLY_IS_NOT_SWITCHED_OVER.nl,
        code: 'recent_only',
      });
    } finally {
      await booted.handle.stop();
    }

    // Finished, from before these doors refused it, and only then the key out of the file.
    await setTo('done');
    writeMapping(cfg, false);
    for (const _boot of ['the first', 'the next']) {
      booted = await boot(cfg, dataDir);
      try {
        expect((await reportOf(booted.base)).verdict).toBe('last_90_days_only');
      } finally {
        await booted.handle.stop();
      }
      expect(await firstCopies(dataDir)).toEqual(['calendar copied once', 'contact copied once']);
      expect(await counted(dataDir)).toEqual(['calendar 40', 'contact 300']);
    }
  }, 240_000);
});
