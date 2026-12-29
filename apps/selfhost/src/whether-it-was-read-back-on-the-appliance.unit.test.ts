// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHETHER A MIGRATION WAS READ BACK, ON THE APPLIANCE (workplan 0189 T1, F22),
 * on the real appliance on PGlite.
 *
 * The step *Confirmed* says *Done* only once a migration was read back. On
 * managed the page learns that from the read of every migration's progress.
 * This edition has no such read: its pages build the same rows from the
 * `/status` they already poll (`progressFromStatus`). So `/status` says it,
 * by the rule `/confirmed-list` reads its last pass by, and without that
 * read's walk over every item.
 *
 * The connectors point at port 1 and the schedule never fires: what is under
 * test is what the status says of the rows a read-back leaves, not a pass.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver } from '@openmig/ledger';
import { progressFromStatus, type StatusReport } from '@openmig/shared';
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

// UUID family 0189f220-…, unused elsewhere in the repo.
const TENANT = '0189f220-e29b-41d4-a716-446655440001';
const MAPPING = '0189f220-e29b-41d4-a716-446655440002';
const ROW = uuidFromString(mappingSeed(TENANT, MAPPING));

const side = (user: string) => ({
  type: 'caldav',
  url: 'http://127.0.0.1:1/remote.php/dav',
  user,
  auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
});

function writeMapping(dir: string): void {
  writeFileSync(
    join(dir, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: side('source'),
      target: side('target'),
      domains: { calendar: { enabled: true, source: side('source'), target: side('target') } },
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

/** A read-back's run row, as a pass leaves it: when it began and ended, hours ago. */
const readBackRow = (dataDir: string, status: string, beganHoursAgo: number, endedHoursAgo: number | null) =>
  asTheDatabase(
    dataDir,
    `INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, started_at, finished_at)
     VALUES ($1, $2, 'confirm', 'manual', $3, now() - make_interval(hours => $4),
             CASE WHEN $5::int IS NULL THEN NULL ELSE now() - make_interval(hours => $5::int) END)`,
    [TENANT, ROW, status, beganHoursAgo, endedHoursAgo],
  );

/** What the status says of it, and what this edition's pages then read (`progressFromStatus`). */
async function saidOf(base: string) {
  const status = (await (await fetch(`${base}/status`)).json()) as StatusReport;
  return { status: status.mappings[0]!.readBack, pages: progressFromStatus(status)[0]!.readBack };
}

describe('whether a migration was read back, on the appliance', () => {
  it('says that none ran, then that one got through and when, then that the next did not finish', async () => {
    const cfg = tempDir('ownpace-readback-cfg-');
    const dataDir = tempDir('ownpace-readback-db-');
    writeMapping(cfg);

    let booted = await boot(cfg, dataDir);
    try {
      const said = await saidOf(booted.base);
      expect(said.status).toEqual({ state: 'not_run' });
      expect(said.pages).toEqual({ state: 'not_run' });
    } finally {
      await booted.handle.stop();
    }

    // One that got through: it began five hours ago and ended one hour ago.
    await readBackRow(dataDir, 'succeeded', 5, 1);
    booted = await boot(cfg, dataDir);
    try {
      const said = await saidOf(booted.base);
      expect(said.status).toEqual({ state: 'done', at: expect.any(String) });
      expect(said.pages).toEqual(said.status);
      const ended = Date.parse((said.status as { at: string }).at);
      // When it ended, not when it began.
      expect(Date.now() - ended).toBeGreaterThan(50 * 60_000);
      expect(Date.now() - ended).toBeLessThan(75 * 60_000);
    } finally {
      await booted.handle.stop();
    }

    // A newer one that failed: the latest decides, and it is neither done nor never run.
    await readBackRow(dataDir, 'failed', 0, 0);
    booted = await boot(cfg, dataDir);
    try {
      const said = await saidOf(booted.base);
      expect(said.status).toEqual({ state: 'unfinished' });
      expect(said.pages).toEqual({ state: 'unfinished' });
    } finally {
      await booted.handle.stop();
    }
  }, 180_000);
});
