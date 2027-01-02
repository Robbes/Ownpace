// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE PRESS THAT LEAVES MANY AS THEY ARE, ON THE REAL APPLIANCE (workplan 0164
 * T6), over PGlite.
 *
 * One web bundle serves both editions, so *Keep all copies* and *Leave them
 * all where they are* ask the appliance what they ask the managed API
 * (`many-kept-with-one-press.unit.test.ts`): the same body, refused in the same
 * words, and answered in the same shape. Both read it with `manyToKeep`.
 *
 * PGlite has one connection, so the rows are written while the appliance is
 * stopped and read again after it stopped, as
 * `a-queue-decision-said-in-dutch-on-the-appliance.unit.test.ts` does.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver } from '@openmig/ledger';
import { KEPT_AT_ONCE, QUEUE_EFFECTS, decisionEffectFields, deletionsKeptEffect, failureGroupEffect, movesKeptEffect } from '@openmig/shared';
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

// UUID family 0164a602-…, unused elsewhere in the repo.
const TENANT = '0164a602-e29b-41d4-a716-446655440001';
const MAPPING = '0164a602-e29b-41d4-a716-446655440002';
const OTHER = '0164a602-e29b-41d4-a716-446655440003';
const rowOf = (mapping: string) => uuidFromString(mappingSeed(TENANT, mapping));

function configDir(): string {
  const dir = tempDir('ownpace-many-cfg-');
  for (const mappingId of [MAPPING, OTHER]) {
    writeFileSync(
      join(dir, `${mappingId}.json`),
      JSON.stringify({
        tenantId: TENANT,
        mappingId,
        schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
        source: {
          type: 'imap-oauth2',
          host: 'localhost',
          port: 1,
          user: `nobody-${mappingId}@invalid`,
          auth: { kind: 'login', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
        },
        target: {
          type: 'jmap',
          baseUrl: 'http://localhost:1',
          user: `nobody-${mappingId}@invalid`,
          auth: { kind: 'basic', passwordFromEnv: 'OPENMIG_TEST_NOPE' },
        },
        domains: {},
      }),
    );
  }
  return dir;
}

async function boot(cfg: string, dataDir: string): Promise<{ handle: SelfhostHandle; base: string }> {
  const handle = await start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir: cfg, port: 0, host: 'localhost' });
  return { handle, base: `http://localhost:${handle.port}` };
}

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

/** A key as the ledger makes one: 64 characters of hex. */
const key = (n: number): string => n.toString(16).padStart(64, '0');
const keys = (...n: number[]): string[] => n.map(key);

describe('one press that leaves many as they are, on the appliance', () => {
  it('closes what is open, passes over the rest, and refuses what the managed API refuses', async () => {
    const cfg = configDir();
    const dataDir = tempDir('ownpace-many-db-');
    // The first start writes the migrations' rows; the items go in beside them.
    await (await boot(cfg, dataDir)).handle.stop();
    // 1 to 4 were deleted, 11 to 14 moved; 4 and 14 were decided before. The
    // other migration has a row under each of those keys too.
    for (const mapping of [MAPPING, OTHER]) {
      await asTheDatabase(
        dataDir,
        `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status,
                           deletion_reported_at, deletion_acknowledged_at, moved_to_collection, moved_recorded_at, move_acknowledged_at)
         SELECT $1, $2, 'file', 'Foto', key, key, 'copied',
                CASE WHEN n < 10 THEN now() END, CASE WHEN n = 4 THEN now() END,
                CASE WHEN n > 10 THEN 'Archief' END, CASE WHEN n > 10 THEN now() END, CASE WHEN n = 14 THEN now() END
         FROM unnest($3::text[], $4::int[]) AS row(key, n)`,
        [TENANT, rowOf(mapping), keys(1, 2, 3, 4, 11, 12, 13, 14), [1, 2, 3, 4, 11, 12, 13, 14]],
      );
    }

    // And 21 to 23 could not be copied.
    for (const mapping of [MAPPING, OTHER]) {
      await asTheDatabase(
        dataDir,
        `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
         SELECT $1, $2, 'file', 'Foto', key, key, 'failed' FROM unnest($3::text[]) AS key`,
        [TENANT, rowOf(mapping), keys(21, 22, 23)],
      );
    }

    const booted = await boot(cfg, dataDir);
    const press = async (path: string, body?: object, mapping = MAPPING) => {
      const res = await fetch(`${booted.base}/mappings/${mapping}/${path}`, {
        method: 'POST',
        ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
      });
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    };
    const keep = (queue: string, naturalKeyHashes: unknown, mapping?: string) =>
      press(queue, { action: 'keep', naturalKeyHashes }, mapping);
    try {
      for (const { queue, first, effect } of [
        { queue: 'deletions', first: 1, effect: deletionsKeptEffect },
        { queue: 'moves', first: 11, effect: movesKeptEffect },
      ]) {
        // Refused, each under its code, and nothing is closed by it: the press after them still finds both.
        const tooMany = await keep(queue, Array.from({ length: KEPT_AT_ONCE + 1 }, (_, i) => key(first + i)));
        expect(tooMany).toMatchObject({ status: 400, body: { error: 'item_keys_required' } });
        expect(await keep(queue, [])).toMatchObject({ status: 400, body: { error: 'item_keys_required' } });
        expect(await keep(queue, ['deleted-there'])).toMatchObject({ status: 400, body: { error: 'item_keys_required' } });
        const apply = await press(queue, { action: 'apply', naturalKeyHashes: keys(first) });
        expect(apply).toEqual({
          status: 400,
          body: { error: 'unknown_action', message: "Unknown action 'apply'. Many items at once can only be kept: send 'keep'." },
        });
        expect(await press(queue)).toMatchObject({ status: 400, body: { error: 'unknown_action' } });
        const nowhere = await keep(queue, keys(first), 'no-such-migration');
        expect(nowhere).toEqual(await press(`${queue}/${key(first)}/keep`, undefined, 'no-such-migration'));
        expect(nowhere.status).toBe(404);

        // A key twice, one that was decided, and one of no row are passed over.
        expect(await keep(queue, keys(first, first, first + 1, first + 3, 99))).toEqual({
          status: 200,
          body: { status: 'ok', action: 'keep', matched: 2, ...decisionEffectFields(effect(2)) },
        });
        expect(await keep(queue, keys(first))).toEqual({
          status: 200,
          body: { status: 'ok', action: 'keep', matched: 0, ...decisionEffectFields(QUEUE_EFFECTS.keptNone) },
        });
      }
      // The third list, at the door that decides a group of failures.
      const without = (naturalKeyHashes: unknown) => press('failures', { action: 'accept', naturalKeyHashes });
      expect(await without(['failed-there'])).toMatchObject({ status: 400, body: { error: 'item_keys_required' } });
      expect(await without(keys(21, 21, 22, 99))).toEqual({
        status: 200,
        body: { status: 'ok', action: 'accept', matched: 2, match: {}, ...decisionEffectFields(failureGroupEffect('accept', 2)) },
      });
    } finally {
      await booted.handle.stop();
    }

    const failed = await asTheDatabase(dataDir, `SELECT mapping_id AS mapping, natural_key_hash AS key FROM item WHERE status = 'failed' ORDER BY 1, 2`);
    expect(failed.filter((r) => r.mapping === rowOf(MAPPING)).map((r) => r.key)).toEqual(keys(23));
    expect(failed.filter((r) => r.mapping === rowOf(OTHER)).map((r) => r.key)).toEqual(keys(21, 22, 23));
    // What was not named is still open, and the other migration's rows were not touched.
    const open = await asTheDatabase(
      dataDir,
      `SELECT mapping_id AS mapping, natural_key_hash AS key FROM item
       WHERE status = 'copied' AND deletion_acknowledged_at IS NULL AND move_acknowledged_at IS NULL ORDER BY 1, 2`,
    );
    const openIn = (mapping: string) => open.filter((r) => r.mapping === rowOf(mapping)).map((r) => r.key);
    expect(openIn(MAPPING)).toEqual(keys(3, 13));
    expect(openIn(OTHER)).toEqual(keys(1, 2, 3, 11, 12, 13));
  }, 180_000);
});
