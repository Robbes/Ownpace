// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION OF ONLY THE LAST 90 DAYS, ON THE APPLIANCE (workplan 0170 D8,
 * §5.3 and §5.4; 2026-12-23), on the real appliance on PGlite.
 *
 * Its End, Keep copying and Finish refuse it, as managed's doors do: it is
 * not switched over before it copies everything. On this edition that is the
 * key `recentOnly` taken out of the mapping file; the boot that finds it gone
 * opens the first copy of mail, files and calendars again, so nothing calls
 * the migration kept in step while its older items are still coming. Until
 * then its report says 90 days, never complete.
 *
 * The connectors point at port 1 and the schedule never fires: what is under
 * test is the doors and the boot, not a pass.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver } from '@openmig/ledger';
import { A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED } from '@openmig/shared';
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
          message: A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED.en,
          messageNl: A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED.nl,
          refused: 'recent_only',
        });
      }
      // Not over it by force either.
      expect((await post(booted.base, '/domains/calendar/end?force=true')).body).toMatchObject({ refused: 'recent_only' });
      expect(await post(booted.base, '/finish?force=true')).toEqual({
        status: 409,
        body: {
          error: 'finish_refused',
          message: `${A_RECENT_ONLY_MIGRATION_IS_NOT_FINISHED.en} Nothing was changed.`,
          code: 'recent_only',
        },
      });
    } finally {
      await booted.handle.stop();
    }

    // Its window is in, as a pass that reached the end of it leaves the rows.
    await asTheDatabase(
      dataDir,
      `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at)
       VALUES ($1, $2, 'calendar', 'completed', now()), ($1, $2, 'contact', 'completed', now())
       ON CONFLICT (tenant_id, mapping_id, domain) DO UPDATE SET state = 'completed', completed_at = now()`,
      [TENANT, ROW],
    );
    // A restart with the same file changes nothing, and its report says what it holds.
    booted = await boot(cfg, dataDir);
    try {
      expect((await reportOf(booted.base)).verdict).toBe('last_90_days_only');
    } finally {
      await booted.handle.stop();
    }
    expect(await firstCopies(dataDir)).toEqual(['calendar copied once', 'contact copied once']);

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
  }, 180_000);
});
