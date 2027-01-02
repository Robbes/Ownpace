// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ALL OLD COPIES OF FILES THAT MOVED, WITH ONE PRESS, ON THE REAL APPLIANCE (workplan 0058 T31), over PGlite.
 *
 * One web bundle serves both editions, so the page asks the appliance what it asks the managed API
 * (`all-old-copies-with-one-press.unit.test.ts` there): the same three doors, the same refusals in the same words, the same answer.
 * What the appliance's pass makes of an order is in orchestration (`all-old-copies-in-a-pass-on-the-appliance`).
 *
 * PGlite has one connection, so the rows are written while the appliance is stopped, as
 * `many-kept-with-one-press-on-the-appliance` does.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver } from '@openmig/ledger';
import { OLD_COPIES_CHANGED, OLD_COPIES_NOT_RUNNING, askedFor, oldCopiesOf, type ItemMove, type OldCopiesOrder } from '@openmig/shared';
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

// UUID family 0058d310-…, unused elsewhere in the repo.
const TENANT = '0058d310-e29b-41d4-a716-446655440001';
const MAPPING = '0058d310-e29b-41d4-a716-446655440002';
const ROW = uuidFromString(mappingSeed(TENANT, MAPPING));

function configDir(): string {
  const dir = tempDir('ownpace-old-copies-cfg-');
  const webdav = { type: 'webdav', url: 'http://localhost:1/dav/', user: 'nobody@invalid', auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' } };
  writeFileSync(
    join(dir, 'mapping.json'),
    JSON.stringify({
      tenantId: TENANT,
      mappingId: MAPPING,
      schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
      source: webdav,
      target: webdav,
      domains: { files: { enabled: true, source: webdav, target: webdav } },
    }),
  );
  return dir;
}

const boot = (cfg: string, dataDir: string): Promise<SelfhostHandle> => start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir: cfg, port: 0, host: 'localhost' });

async function asTheDatabase(dataDir: string, text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const driver = pgliteDriver({ dataDir });
  const conn = await driver.acquire();
  try {
    return (await conn.query(text, params)).rows as Array<Record<string, unknown>>;
  } finally {
    conn.release();
    await driver.end();
  }
}
const key = (n: number): string => n.toString(16).padStart(64, '0');

describe('one press for all old copies, on the appliance', () => {
  it('keeps the order, says how far it is, stops it, and refuses what the managed API refuses', async () => {
    const [cfg, dataDir] = [configDir(), tempDir('ownpace-old-copies-db-')];
    // The first start writes the migration's rows; the files go in beside them.
    await (await boot(cfg, dataDir)).stop();
    await asTheDatabase(dataDir, `UPDATE mailbox_mapping SET status = 'paused' WHERE id = $1`, [ROW]);
    for (let n = 1; n <= 3; n += 1) {
      await asTheDatabase(
        dataDir,
        `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, source_ref_href, content_hash, status,
                           moved_to_collection, moved_to_natural_key_hash, moved_recorded_at)
         VALUES ($1, $2, 'file', 'Photos', $3, $4, $5, $6, 'copied', 'Photos', $7, now()),
                ($1, $2, 'file', 'Photos', $8, $7, $5, $6, 'copied', NULL, NULL, NULL)`,
        [TENANT, ROW, `photos/${n}.jpg`, key(2 * n), `id:${n}`, `h:${n}`, key(2 * n + 1), `Photos/${n}.jpg`],
      );
    }

    const talk = (handle: SelfhostHandle) => async (path: string, body?: object, mapping = MAPPING) => {
      const res = await fetch(`http://localhost:${handle.port}/mappings/${mapping}/moves/old-copies${path}`, {
        ...(body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      });
      return { status: res.status, body: (await res.json()) as { oldCopies?: OldCopiesOrder; error?: string } };
    };
    const onThePage = async (handle: SelfhostHandle) =>
      ((await (await fetch(`http://localhost:${handle.port}/moves`)).json()) as Record<string, { open: ItemMove[]; oldCopies?: OldCopiesOrder }>)[MAPPING]!;

    // Paused: no pass would carry it out, so nothing is kept.
    let handle = await boot(cfg, dataDir);
    let ask = talk(handle);
    try {
      const { open, oldCopies } = await onThePage(handle);
      expect(oldCopies).toBeUndefined();
      expect(open.map(({ from, to, sameFile }) => ({ from, to, sameFile }))).toEqual(Array(3).fill({ from: 'photos', to: 'Photos', sameFile: true }));
      expect(await ask('')).toEqual({ status: 200, body: {} });
      expect(await ask('', askedFor(oldCopiesOf(open)))).toEqual({ status: 409, body: { ...OLD_COPIES_NOT_RUNNING } });
      expect(await ask('/stop', {})).toEqual({ status: 200, body: {} });
    } finally {
      await handle.stop();
    }

    await asTheDatabase(dataDir, `UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [ROW]);
    handle = await boot(cfg, dataDir);
    ask = talk(handle);
    try {
      const asked = askedFor(oldCopiesOf((await onThePage(handle)).open))!;
      expect(asked.count).toBe(3);
      expect(await ask('', {})).toMatchObject({ status: 400, body: { error: 'count_required' } });
      expect(await ask('', { ...asked, count: 2 })).toEqual({ status: 409, body: { ...OLD_COPIES_CHANGED } });
      for (const path of ['', '/stop']) expect((await ask(path, { ...asked }, 'no-such-migration')).status).toBe(404);

      const pressed = await ask('', asked);
      expect(pressed).toEqual({ status: 202, body: { oldCopies: { orderedAt: expect.any(String), count: 3, removed: 0, stayed: [], state: 'going' } } });
      // The pass it starts has no account to reach here, so the order waits for the next one. It is told wherever the list is read.
      expect((await onThePage(handle)).oldCopies).toEqual(pressed.body.oldCopies);
      expect((await ask('', asked)).body).toEqual(pressed.body);
      expect(await ask('/stop', {})).toMatchObject({ status: 200, body: { oldCopies: { removed: 0, state: 'stopped', stoppedBecause: 'stopped_by_hand' } } });
      expect((await ask('')).body.oldCopies?.state).toBe('stopped');
    } finally {
      await handle.stop();
    }
    expect(await asTheDatabase(dataDir, `SELECT actor, action, detail FROM audit_log WHERE action LIKE 'apply_relocation%'`)).toEqual([
      { actor: 'operator', action: 'apply_relocation.all_ordered', detail: { mappingId: ROW, count: 3 } },
    ]);
  }, 180_000);
});
