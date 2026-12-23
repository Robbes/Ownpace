// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION THAT STOPPED UNTIL SOMEBODY ACTS, ON THE APPLIANCE (2026-12-23),
 * on the real appliance on PGlite.
 *
 * Its digest and its *Needs you* counted queues only, as managed's did, so a
 * refused password showed in neither. Both ask one collector now, and that
 * collector asks the ledger what failed until somebody acts. This holds that
 * the appliance hands it that read: without it every test of the collector
 * stays green and no owner hears of it.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver } from '@openmig/ledger';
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

// UUID family 0030b2d0-…, unused elsewhere in the repo.
const TENANT = '0030b2d0-e29b-41d4-a716-446655440001';
const MAPPING = '0030b2d0-e29b-41d4-a716-446655440002';
const ROW = uuidFromString(mappingSeed(TENANT, MAPPING));

const side = (user: string) => ({
  type: 'caldav',
  url: 'http://127.0.0.1:1/remote.php/dav',
  user,
  auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
});

function configDir(): string {
  const dir = tempDir('ownpace-needs-cfg-');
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
  return dir;
}

const boot = (cfg: string, dataDir: string): Promise<SelfhostHandle> =>
  start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir: cfg, port: 0, host: '127.0.0.1' });

describe('what needs you on the appliance', () => {
  it('names the data type whose last pass was refused until somebody acts', async () => {
    const cfg = configDir();
    const dataDir = tempDir('ownpace-needs-db-');
    // Once for its rows; then the state a refused pass leaves, by hand.
    await (await boot(cfg, dataDir)).stop();
    const driver = pgliteDriver({ dataDir });
    const conn = await driver.acquire();
    try {
      await conn.query(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [ROW]);
      await conn.query(
        `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, last_error, last_error_category, failed_side)
         VALUES ($1, $2, 'calendar', 'failed', '401 Unauthorized', 'auth_expired', 'source')
         ON CONFLICT (tenant_id, mapping_id, domain) DO UPDATE
           SET state = 'failed', last_error_category = 'auth_expired', failed_side = 'source'`,
        [TENANT, ROW],
      );
    } finally {
      conn.release();
      await driver.end();
    }

    const handle = await boot(cfg, dataDir);
    try {
      const attention = (await (await fetch(`http://127.0.0.1:${handle.port}/attention`)).json()) as {
        mappings: Array<{ mappingId: string; failing?: string[] }>;
      };
      expect(attention.mappings.find((m) => m.mappingId === MAPPING)?.failing).toEqual(['calendar']);
    } finally {
      await handle.stop();
    }
  }, 120_000);
});
